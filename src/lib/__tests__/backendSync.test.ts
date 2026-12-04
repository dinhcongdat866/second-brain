/**
 * Retry semantics for fetchDocSync — the fetch that gates the document
 * loading overlay and the weekly-planner first paint.
 *
 *   - 404 = "doc never saved": a definitive answer, no retry.
 *   - other 4xx (401, 403…) = deterministic: fail fast, no retry.
 *   - network errors / 5xx = transient (cold Fly machine, Neon resume):
 *     retried with backoff, then give up with null.
 *
 * Plus the framing that /sync uses to return a snapshot and its deltas in one
 * body — a bad split there would silently corrupt a document on load.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../http', () => {
  class HttpError extends Error {
    status: number;
    path: string;
    constructor(status: number, path: string) {
      super(`Backend responded ${status} for ${path}`);
      this.status = status;
      this.path = path;
    }
  }
  return { HttpError, apiFetch: vi.fn() };
});
vi.mock('../authToken', () => ({ getCachedToken: () => null }));

import * as Y from 'yjs';
import { apiFetch, HttpError } from '../http';
import {
  applyServerState,
  createYjsSyncer,
  fetchDocSync,
  parseSyncFrames,
  stateVectorOfUpdates,
} from '../backendSync';

const apiFetchMock = vi.mocked(apiFetch);

/** Build a /sync body: [4-byte big-endian length][bytes] per update. */
function framed(...updates: number[][]): ArrayBuffer {
  const total = updates.reduce((n, u) => n + 4 + u.length, 0);
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let off = 0;
  for (const u of updates) {
    view.setUint32(off, u.length);
    off += 4;
    bytes.set(u, off);
    off += u.length;
  }
  return buf;
}

function syncResponse(buf: ArrayBuffer, maxUpdateId = 0): Response {
  return {
    arrayBuffer: async () => buf,
    headers: { get: (k: string) => (k === 'X-Max-Update-Id' ? String(maxUpdateId) : null) },
  } as unknown as Response;
}

beforeEach(() => {
  vi.useFakeTimers();
  apiFetchMock.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('parseSyncFrames', () => {
  it('splits a snapshot followed by its deltas', () => {
    const parsed = parseSyncFrames(framed([1, 2, 3], [4], [5, 6]));
    expect(parsed.map((u) => [...u])).toEqual([[1, 2, 3], [4], [5, 6]]);
  });

  it('returns nothing for an empty body', () => {
    expect(parseSyncFrames(new ArrayBuffer(0))).toEqual([]);
  });

  it('keeps the frames that parsed when the body is truncated', () => {
    const full = framed([1, 2, 3], [7, 7, 7, 7]);
    const cut = full.slice(0, full.byteLength - 2);
    expect(parseSyncFrames(cut).map((u) => [...u])).toEqual([[1, 2, 3]]);
  });
});

describe('fetchDocSync retry semantics', () => {
  it('returns the updates and the max id on first success', async () => {
    apiFetchMock.mockResolvedValueOnce(syncResponse(framed([1, 2, 3]), 7));
    const result = await fetchDocSync('doc-a');
    expect(result?.updates.map((u) => [...u])).toEqual([[1, 2, 3]]);
    expect(result?.maxUpdateId).toBe(7);
    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it('404 (never saved) returns null without retrying', async () => {
    apiFetchMock.mockRejectedValueOnce(new HttpError(404, '/documents/doc-a/sync'));
    expect(await fetchDocSync('doc-a')).toBeNull();
    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it('deterministic 4xx (401) fails fast without retrying', async () => {
    apiFetchMock.mockRejectedValueOnce(new HttpError(401, '/documents/doc-a/sync'));
    expect(await fetchDocSync('doc-a')).toBeNull();
    expect(apiFetchMock).toHaveBeenCalledTimes(1);
  });

  it('recovers when a transient network error clears before retries run out', async () => {
    apiFetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(syncResponse(framed([9]), 2));
    const pending = fetchDocSync('doc-a');
    await vi.runAllTimersAsync();
    expect((await pending)?.updates.map((u) => [...u])).toEqual([[9]]);
    expect(apiFetchMock).toHaveBeenCalledTimes(3);
  });

  it('retries 5xx (cold start) and gives up with null after the backoff schedule', async () => {
    apiFetchMock.mockRejectedValue(new HttpError(502, '/documents/doc-a/sync'));
    const pending = fetchDocSync('doc-a');
    await vi.runAllTimersAsync();
    expect(await pending).toBeNull();
    expect(apiFetchMock).toHaveBeenCalledTimes(4); // initial + one per backoff delay
  });
});

/**
 * flush() runs on every visibilitychange to hidden — every tab switch, window
 * blur and phone screen lock. It uploads the whole document, which on a mature
 * notebook is megabytes, so firing it when nothing changed is pure waste on a
 * loop.
 */
let seq = 0;

describe('createYjsSyncer flush', () => {
  const DEBOUNCE = 4000;

  /** 404 on the read (nothing stored yet), success on every write. */
  function stubBackend() {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.includes('/sync')) throw new HttpError(404, path);
      return {} as Response;
    });
  }

  const posted = (suffix: string) =>
    apiFetchMock.mock.calls.filter((c) => String(c[0]).includes(suffix)).length;

  /** A doc whose first server read has already settled (404: nothing stored). */
  async function setup() {
    stubBackend();
    const ydoc = new Y.Doc();
    const docId = `flush-${++seq}`;
    await applyServerState(docId, ydoc);
    apiFetchMock.mockClear();
    return { ydoc, syncer: createYjsSyncer(docId, ydoc, DEBOUNCE) };
  }

  const edit = (ydoc: Y.Doc, value: string) => ydoc.getMap('m').set('k', value);

  it('makes no request at all when the document has not changed', async () => {
    const { syncer } = await setup();
    syncer.flush();
    await vi.runAllTimersAsync();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('snapshots when there are unsaved edits', async () => {
    const { ydoc, syncer } = await setup();
    edit(ydoc, 'one');
    syncer.flush();
    await vi.runAllTimersAsync();
    expect(posted('/state')).toBe(1);
  });

  it('still snapshots after the debounce already appended, to collapse the log', async () => {
    const { ydoc, syncer } = await setup();
    edit(ydoc, 'one');
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    expect(posted('/updates')).toBe(1); // dirty is false again from here on

    syncer.flush();
    await vi.runAllTimersAsync();
    expect(posted('/state')).toBe(1);
  });

  it('goes quiet again once a snapshot has caught everything up', async () => {
    const { ydoc, syncer } = await setup();
    edit(ydoc, 'one');
    syncer.flush();
    await vi.runAllTimersAsync();
    const before = apiFetchMock.mock.calls.length;

    syncer.flush(); // second tab switch, no edit in between
    syncer.flush(); // third
    await vi.runAllTimersAsync();
    expect(apiFetchMock.mock.calls.length).toBe(before);
  });
});

describe('stateVectorOfUpdates', () => {
  it('matches the state vector of a document built from the same updates', () => {
    const a = new Y.Doc();
    const deltas: Uint8Array[] = [];
    a.getMap('m').set('k', 'one');
    const snapshot = Y.encodeStateAsUpdate(a);
    a.on('update', (u: Uint8Array) => deltas.push(u));
    a.getMap('m').set('k', 'two');
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    b.getMap('m').set('other', 'three');
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)));

    expect(Y.decodeStateVector(stateVectorOfUpdates([snapshot, ...deltas])))
      .toEqual(Y.decodeStateVector(Y.encodeStateVector(a)));
  });

  it('stops at a gap instead of claiming what is not there', () => {
    const a = new Y.Doc();
    const deltas: Uint8Array[] = [];
    a.on('update', (u: Uint8Array) => deltas.push(u));
    a.getMap('m').set('k', 'one');
    a.getMap('m').set('k', 'two');
    a.getMap('m').set('k', 'three');
    const first = Y.decodeStateVector(Y.encodeStateVectorFromUpdate(deltas[0])).get(a.clientID);

    const sv = Y.decodeStateVector(stateVectorOfUpdates([deltas[0], deltas[2]]));
    expect(sv.get(a.clientID)).toBe(first);
  });
});

describe('createYjsSyncer deltas', () => {
  const DEBOUNCE = 4000;

  /** A server already holding `stored`, recording every write it receives. */
  function serverWith(stored: Uint8Array[], maxUpdateId = 0) {
    const writes: { path: string; body: Uint8Array }[] = [];
    apiFetchMock.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.includes('/sync')) {
        if (stored.length === 0) throw new HttpError(404, path);
        return syncResponse(framed(...stored.map((u) => Array.from(u))), maxUpdateId);
      }
      writes.push({ path, body: new Uint8Array(await (init!.body as Blob).arrayBuffer()) });
      return {} as Response;
    });
    return writes;
  }

  function seeded() {
    const origin = new Y.Doc();
    for (let i = 0; i < 200; i++) origin.getMap('m').set(`key-${i}`, `value number ${i}`);
    return Y.encodeStateAsUpdate(origin);
  }

  const structs = (update: Uint8Array) => Y.decodeUpdate(update).structs.length;

  it('does not upload the document again just because the cache loaded it', async () => {
    const state = seeded();
    const writes = serverWith([state]);
    const docId = `delta-${++seq}`;
    const ydoc = new Y.Doc();
    createYjsSyncer(docId, ydoc, DEBOUNCE);

    Y.applyUpdate(ydoc, state, 'indexeddb'); // the cache finishing its load
    await applyServerState(docId, ydoc);
    await vi.advanceTimersByTimeAsync(DEBOUNCE);

    expect(writes).toHaveLength(1);
    expect(structs(writes[0].body)).toBe(0);
    expect(writes[0].body.byteLength).toBeLessThan(state.byteLength / 10);
  });

  it('sends exactly the edits the server lacks when the cache is ahead of it', async () => {
    const state = seeded();
    const writes = serverWith([state]);
    const docId = `delta-${++seq}`;
    const offline = new Y.Doc();
    Y.applyUpdate(offline, state);
    offline.getMap('m').set('typed-offline', 'never reached the server');

    const ydoc = new Y.Doc();
    createYjsSyncer(docId, ydoc, DEBOUNCE);
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(offline), 'indexeddb');
    await applyServerState(docId, ydoc);
    await vi.advanceTimersByTimeAsync(DEBOUNCE);

    const server = new Y.Doc();
    Y.applyUpdate(server, state);
    Y.applyUpdate(server, writes[0].body);
    expect(server.getMap('m').get('typed-offline')).toBe('never reached the server');
    expect(writes[0].body.byteLength).toBeLessThan(state.byteLength / 10);
  });

  it('holds the first save until the server read settles, then falls back after the wait', async () => {
    const writes = serverWith([seeded()]);
    const ydoc = new Y.Doc();
    createYjsSyncer(`delta-${++seq}`, ydoc, DEBOUNCE);

    ydoc.getMap('m').set('k', 'typed before the server answered');
    await vi.advanceTimersByTimeAsync(DEBOUNCE * 3);
    expect(writes).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(writes).toHaveLength(1);
    expect(structs(writes[0].body)).toBeGreaterThan(0);
  });

  it('keeps an edit made while a save was in flight', async () => {
    const writes = serverWith([]);
    const docId = `delta-${++seq}`;
    const ydoc = new Y.Doc();
    await applyServerState(docId, ydoc);
    createYjsSyncer(docId, ydoc, DEBOUNCE);

    let release = () => {};
    apiFetchMock.mockImplementationOnce(async (_path: string, init?: RequestInit) => {
      const body = new Uint8Array(await (init!.body as Blob).arrayBuffer());
      await new Promise<void>((resolve) => { release = resolve; });
      writes.push({ path: 'first', body });
      return {} as Response;
    });

    ydoc.getMap('m').set('a', 'first');
    await vi.advanceTimersByTimeAsync(DEBOUNCE);
    ydoc.getMap('m').set('b', 'typed during the request');
    release();
    await vi.advanceTimersByTimeAsync(DEBOUNCE * 2);

    const server = new Y.Doc();
    for (const w of writes) Y.applyUpdate(server, w.body);
    expect(server.getMap('m').get('b')).toBe('typed during the request');
  });

  it('passes the id it merged up to, so the snapshot collapses the log', async () => {
    const writes = serverWith([seeded()], 42);
    const docId = `delta-${++seq}`;
    const ydoc = new Y.Doc();
    const syncer = createYjsSyncer(docId, ydoc, DEBOUNCE);
    await applyServerState(docId, ydoc);

    ydoc.getMap('m').set('k', 'edit');
    syncer.flush();
    await vi.runAllTimersAsync();

    expect(writes.map((w) => w.path)).toEqual([`/documents/${docId}/state?up_to=42`]);
  });

  it('never snapshots over a server it could not read, and appends instead', async () => {
    const paths: string[] = [];
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path.includes('/sync')) throw new HttpError(503, path);
      paths.push(path);
      return {} as Response;
    });
    const ydoc = new Y.Doc();
    const syncer = createYjsSyncer(`delta-${++seq}`, ydoc, DEBOUNCE);

    ydoc.getMap('m').set('k', 'edit');
    syncer.flush();
    await vi.runAllTimersAsync();

    expect(paths.some((p) => p.includes('/state'))).toBe(false);
    expect(paths.filter((p) => p.endsWith('/updates'))).toHaveLength(1);
  });
});
