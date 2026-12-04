/**
 * The browser side of an agent run: reading the event stream the backend
 * sends, and turning it into the three callbacks the AI cell acts on.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../lib/http', () => {
  class HttpError extends Error {
    status: number;
    constructor(status: number, path: string) {
      super(`Backend responded ${status} for ${path}`);
      this.status = status;
    }
  }
  return { HttpError, apiFetch: vi.fn() };
});

import { apiFetch, HttpError } from '../../lib/http';
import {
  applyStep,
  createSseParser,
  localToday,
  streamAgentReply,
  type AgentEvent,
  type AgentStep,
} from '../agentStream';

const apiFetchMock = vi.mocked(apiFetch);

const frame = (event: AgentEvent) =>
  `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;

/** A response whose body arrives in the given pieces. */
function streamed(...pieces: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const piece of pieces) controller.enqueue(encoder.encode(piece));
      controller.close();
    },
  });
  return { body } as Response;
}

function run(signal = new AbortController().signal) {
  const seen = {
    text: '',
    steps: [] as AgentStep[][],
    done: vi.fn(),
    error: vi.fn(),
  };
  const finished = streamAgentReply(
    {
      prompt: 'hỏi',
      history: [],
      model: 'claude-sonnet-4-6',
      docId: 'd',
      cellId: 'c',
      context: '',
      userApiKey: 'key',
      signal,
    },
    {
      onText: (delta) => { seen.text += delta; },
      onSteps: (steps) => seen.steps.push(steps),
      onDone: seen.done,
      onError: seen.error,
    },
  );
  return { seen, finished };
}

beforeEach(() => {
  apiFetchMock.mockReset();
});

describe('createSseParser', () => {
  it('emits one event per frame, however the bytes were split', () => {
    const events: AgentEvent[] = [];
    const feed = createSseParser((e) => events.push(e));
    const wire = frame({ type: 'text', delta: 'Xin ' }) + frame({ type: 'text', delta: 'chào' });
    for (const ch of wire) feed(ch);
    expect(events).toEqual([
      { type: 'text', delta: 'Xin ' },
      { type: 'text', delta: 'chào' },
    ]);
  });

  it('keeps an unfinished frame until the rest arrives', () => {
    const events: AgentEvent[] = [];
    const feed = createSseParser((e) => events.push(e));
    const wire = frame({ type: 'text', delta: 'một' });
    feed(wire.slice(0, 20));
    expect(events).toEqual([]);
    feed(wire.slice(20));
    expect(events).toHaveLength(1);
  });

  it('drops a malformed frame and carries on', () => {
    const events: AgentEvent[] = [];
    const feed = createSseParser((e) => events.push(e));
    feed('event: text\ndata: {not json\n\n' + frame({ type: 'text', delta: 'ok' }));
    expect(events).toEqual([{ type: 'text', delta: 'ok' }]);
  });
});

describe('applyStep', () => {
  it('appends a new call and completes it in place', () => {
    const running = applyStep([], { id: 'a', tool: 'get_week_plan', args: {}, status: 'running' });
    const done = applyStep(running, {
      id: 'a', tool: 'get_week_plan', status: 'done', summary: '3 todos', ms: 12,
    });
    expect(done).toEqual([
      { id: 'a', tool: 'get_week_plan', args: {}, status: 'done', summary: '3 todos', ms: 12 },
    ]);
    expect(running[0].status).toBe('running'); // the earlier list is untouched
  });
});

describe('localToday', () => {
  it('is the local calendar date, zero-padded', () => {
    expect(localToday(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});

describe('streamAgentReply', () => {
  it('relays steps, text and the final usage', async () => {
    apiFetchMock.mockResolvedValue(streamed(
      frame({ type: 'step', id: 'a', tool: 'get_week_plan', args: {}, status: 'running' }),
      frame({ type: 'step', id: 'a', tool: 'get_week_plan', status: 'done', summary: '3 todos', ms: 9 }),
      frame({ type: 'text', delta: 'Còn ' }) + frame({ type: 'text', delta: '2 việc.' }),
      frame({
        type: 'done',
        cost_usd: 0.0123,
        usage: { input: 100, output: 20, cache_read: 5, cache_creation: 7 },
      }),
    ));
    const { seen, finished } = run();
    await finished;

    expect(seen.text).toBe('Còn 2 việc.');
    expect(seen.steps.map((s) => s[0].status)).toEqual(['running', 'done']);
    expect(seen.done).toHaveBeenCalledWith({
      inputTokens: 100, outputTokens: 20, cacheReadTokens: 5, cacheCreationTokens: 7, costUsd: 0.0123,
    });
    expect(seen.error).not.toHaveBeenCalled();
  });

  it('sends the key as a header and the local date in the body', async () => {
    apiFetchMock.mockResolvedValue(streamed(frame({
      type: 'done', cost_usd: 0, usage: { input: 0, output: 0, cache_read: 0, cache_creation: 0 },
    })));
    await run().finished;

    const [path, init] = apiFetchMock.mock.calls[0];
    expect(path).toBe('/agent/run');
    expect((init!.headers as Record<string, string>)['x-user-api-key']).toBe('key');
    const body = JSON.parse(init!.body as string);
    expect(body).toMatchObject({ prompt: 'hỏi', model: 'claude-sonnet-4-6', doc_id: 'd', cell_id: 'c' });
    expect(body.today).toBe(localToday());
  });

  it('reports an error event from the server', async () => {
    apiFetchMock.mockResolvedValue(streamed(
      frame({ type: 'text', delta: 'Đang ' }),
      frame({ type: 'error', message: 'invalid x-api-key' }),
    ));
    const { seen, finished } = run();
    await finished;
    expect(seen.error.mock.calls[0][0].message).toBe('invalid x-api-key');
    expect(seen.done).not.toHaveBeenCalled();
  });

  it('treats a stream that ends without a verdict as a failure', async () => {
    apiFetchMock.mockResolvedValue(streamed(frame({ type: 'text', delta: 'nửa chừng' })));
    const { seen, finished } = run();
    await finished;
    expect(seen.error).toHaveBeenCalledTimes(1);
    expect(seen.done).not.toHaveBeenCalled();
  });

  it('explains a rejected request instead of showing a status code', async () => {
    apiFetchMock.mockRejectedValue(new HttpError(400, '/agent/run'));
    const { seen, finished } = run();
    await finished;
    expect(seen.error.mock.calls[0][0].message).toMatch(/API key/);
  });

  it('ends quietly when the user stopped it', async () => {
    const ac = new AbortController();
    apiFetchMock.mockImplementation(async () => {
      ac.abort();
      throw new DOMException('aborted', 'AbortError');
    });
    const { seen, finished } = run(ac.signal);
    await finished;
    expect(seen.done).toHaveBeenCalledTimes(1);
    expect(seen.error).not.toHaveBeenCalled();
  });
});
