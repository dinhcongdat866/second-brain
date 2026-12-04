import { apiFetch, HttpError } from '../lib/http';
import type { Turn } from './historyCompressor';
import type { UsageStats } from './claudeStream';

/** One tool call of an agent run, as shown in the turn's step list. */
export interface AgentStep {
  id: string;
  tool: string;
  args?: Record<string, unknown>;
  status: 'running' | 'done';
  summary?: string;
  ms?: number;
}

export type AgentEvent =
  | ({ type: 'step' } & AgentStep)
  | { type: 'text'; delta: string }
  | {
      type: 'done';
      cost_usd: number;
      usage: { input: number; output: number; cache_read: number; cache_creation: number };
    }
  | { type: 'error'; message: string };

/**
 * Incremental server-sent-event reader. Feed it whatever bytes arrived; it
 * calls back once per complete event and keeps a partial one for next time.
 */
export function createSseParser(onEvent: (event: AgentEvent) => void) {
  let buffer = '';
  return (chunk: string): void => {
    buffer += chunk.replace(/\r\n/g, '\n');
    let end = buffer.indexOf('\n\n');
    while (end !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) {
        try {
          onEvent(JSON.parse(data) as AgentEvent);
        } catch {
          /* a malformed event is dropped, the stream goes on */
        }
      }
      end = buffer.indexOf('\n\n');
    }
  };
}

/** Merge a step event into the list: a new id is appended, a known one updated. */
export function applyStep(steps: AgentStep[], event: AgentStep): AgentStep[] {
  const { id, tool, args, status, summary, ms } = event;
  const i = steps.findIndex((s) => s.id === id);
  if (i === -1) return [...steps, { id, tool, args, status, summary, ms }];
  const next = steps.slice();
  next[i] = { ...next[i], status, summary: summary ?? next[i].summary, ms: ms ?? next[i].ms };
  return next;
}

/** The browser's own date. "This week" has to mean the user's week, not UTC's. */
export function localToday(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

export interface AgentRequest {
  prompt: string;
  history: Turn[];
  model: string;
  docId: string;
  cellId: string;
  context: string;
  userApiKey: string;
  signal: AbortSignal;
}

export interface AgentHandlers {
  onText: (delta: string) => void;
  onSteps: (steps: AgentStep[]) => void;
  onDone: (usage: UsageStats) => void;
  onError: (err: Error) => void;
}

/**
 * Run the notebook agent on the backend and relay its events.
 *
 * The loop is server-side, so this only reads: text goes to `onText`, tool
 * calls to `onSteps`, and exactly one of `onDone` / `onError` ends it.
 */
export async function streamAgentReply(req: AgentRequest, on: AgentHandlers): Promise<void> {
  let steps: AgentStep[] = [];
  let ended = false;
  const finish = (fn: () => void) => {
    if (ended) return;
    ended = true;
    fn();
  };

  try {
    const res = await apiFetch('/agent/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-api-key': req.userApiKey },
      body: JSON.stringify({
        prompt: req.prompt,
        history: req.history,
        model: req.model,
        doc_id: req.docId,
        cell_id: req.cellId,
        today: localToday(),
        context: req.context,
      }),
      signal: req.signal,
    });

    const feed = createSseParser((event) => {
      if (event.type === 'text') {
        on.onText(event.delta);
      } else if (event.type === 'step') {
        steps = applyStep(steps, event);
        on.onSteps(steps);
      } else if (event.type === 'done') {
        finish(() =>
          on.onDone({
            inputTokens: event.usage.input,
            outputTokens: event.usage.output,
            cacheReadTokens: event.usage.cache_read,
            cacheCreationTokens: event.usage.cache_creation,
            costUsd: event.cost_usd,
          }),
        );
      } else {
        finish(() => on.onError(new Error(event.message)));
      }
    });

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      feed(decoder.decode(value, { stream: true }));
    }
    feed('\n\n');
    finish(() => on.onError(new Error('The agent stopped without finishing.')));
  } catch (err) {
    if (req.signal.aborted) {
      finish(() =>
        on.onDone({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0, costUsd: 0 }),
      );
      return;
    }
    const message =
      err instanceof HttpError && err.status === 400
        ? 'The agent needs your Anthropic API key and a Claude model.'
        : err instanceof Error ? err.message : String(err);
    finish(() => on.onError(new Error(message)));
  }
}
