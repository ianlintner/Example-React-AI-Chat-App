import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_RUN_PARAM,
  ACTIVE_THREAD_PARAM,
  fetchThread,
  fetchThreads,
  createThread,
  useThreads,
  writeSearchParam,
} from './use-threads';
import { useRunResume, rememberRun } from './use-run-resume';

const info = (threadId: string, title: string) => ({
  threadId,
  title,
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
  sessionStorage.clear();
});

beforeEach(() => {
  window.history.replaceState({}, '', '/');
});

describe('thread history hook', () => {
  it('lists threads from GET /threads', async () => {
    const list = [info('thr_1', 'One'), info('thr_2', 'Two')];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ threads: list }))),
    );
    const { result } = renderHook(() => useThreads());
    await waitFor(() => expect(result.current.threads).toHaveLength(2));
    expect(result.current.threads[1]?.title).toBe('Two');
  });

  it('loads a thread’s messages from GET /threads/:threadId', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ...info('thr_1', 'One'), messages: [] })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const detail = await fetchThread('thr_1');
    expect(detail.threadId).toBe('thr_1');
    expect((fetchMock.mock.calls[0] as unknown as string[])[0]).toBe(
      'http://127.0.0.1:8787/threads/thr_1',
    );
  });

  it('treats a missing thread as empty history', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );
    const detail = await fetchThread('thr_unknown');
    expect(detail.messages).toEqual([]);
  });

  it('creates a thread with POST /threads and selects it', async () => {
    const created = info('thr_new', 'New thread');
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return new Response(JSON.stringify(created), { status: 201 });
      }
      return new Response(JSON.stringify({ threads: [] }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useThreads());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.create('New thread');
    });
    expect(result.current.activeId).toBe('thr_new');
    expect(result.current.threads[0]?.title).toBe('New thread');
    expect(
      new URLSearchParams(window.location.search).get(ACTIVE_THREAD_PARAM),
    ).toBe('thr_new');
  });

  it('reports a failed list request without throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('no', { status: 500 })),
    );
    const { result } = renderHook(() => useThreads());
    await waitFor(() => expect(result.current.error).toBe('threads: 500'));
    expect(result.current.threads).toEqual([]);
  });

  it('keeps the rest of the query string when storing ids', () => {
    window.history.replaceState({}, '', '/?view=compact');
    writeSearchParam(ACTIVE_RUN_PARAM, 'run_1');
    expect(window.location.search).toContain('view=compact');
    expect(
      new URLSearchParams(window.location.search).get(ACTIVE_RUN_PARAM),
    ).toBe('run_1');
    writeSearchParam(ACTIVE_RUN_PARAM, null);
    expect(
      new URLSearchParams(window.location.search).has(ACTIVE_RUN_PARAM),
    ).toBe(false);
  });
});

describe('chat run replay hook', () => {
  const sseStream = (chunks: unknown[]) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const text =
          chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join('') +
          'data: [DONE]\n\n';
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    });
    return new Response(body, { status: 200 });
  };

  it('replays a chat run from GET /chat/:runId/stream, not /runs', async () => {
    window.history.replaceState(
      {},
      '',
      '/?thread=thr_1&run=run_1&resumeThread=thr_1',
    );
    const fetchMock = vi.fn(async () =>
      sseStream([
        { type: 'start', messageId: 'm1' },
        { type: 'data-plan', id: 'p1', data: { planId: 'p1' } },
        { type: 'text-delta', id: 't1', delta: 'Replayed' },
        { type: 'finish', finishReason: 'stop' },
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useRunResume('thr_1'));
    await waitFor(() => expect(result.current.snapshot?.text).toBe('Replayed'));
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(
      'http://127.0.0.1:8787/chat/run_1/stream?from=0',
    );
    expect(result.current.snapshot?.parts[0]?.name).toBe('plan');
    await waitFor(() => expect(result.current.resumable).toBe(false));
    expect(result.current.snapshot?.status).toBe('completed');
    expect(
      new URLSearchParams(window.location.search).has(ACTIVE_RUN_PARAM),
    ).toBe(false);
  });

  it('ignores a run saved for a different thread', async () => {
    window.history.replaceState(
      {},
      '',
      '/?thread=thr_2&run=run_1&resumeThread=thr_1',
    );
    const fetchMock = vi.fn(async () => sseStream([]));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useRunResume('thr_2'));
    await waitFor(() => expect(result.current.runId).toBeNull());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('clears the run when the replay endpoint reports a missing run', async () => {
    window.history.replaceState({}, '', '/?run=run_1');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );
    const { result } = renderHook(() => useRunResume());
    await waitFor(() => expect(result.current.runId).toBeNull());
    expect(
      new URLSearchParams(window.location.search).has(ACTIVE_RUN_PARAM),
    ).toBe(false);
  });

  it('remembers the run id and its thread together', () => {
    window.history.replaceState({}, '', '/?thread=thr_1');
    rememberRun('run_9', 'thr_1');
    expect(
      new URLSearchParams(window.location.search).get(ACTIVE_RUN_PARAM),
    ).toBe('run_9');
    expect(
      new URLSearchParams(window.location.search).get('resumeThread'),
    ).toBe('thr_1');
  });
});

describe('thread helper request shapes', () => {
  it('sends credentials and a JSON title on creation', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify(info('thr_x', 'x')), { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const created = await createThread('x');
    expect(created.threadId).toBe('thr_x');
    expect(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1],
    ).toMatchObject({
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({ title: 'x' }),
    });
  });

  it('normalizes a list response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ threads: [info('thr_a', 'A')] })),
      ),
    );
    expect((await fetchThreads())[0]?.threadId).toBe('thr_a');
  });
});
