/**
 * Client-side thread history for the live client. The agent already owns
 * thread CRUD; these helpers only wrap `GET/POST /threads` and
 * `GET /threads/:threadId`, and keep the selected thread in the URL so a
 * reload can restore it.
 */
import type { AgentUIMessage } from '@agent-chat/contract';
import { useCallback, useEffect, useState } from 'react';
import type { RunStatus } from '@/components/shell/thread-sidebar';

export const AGENT_URL =
  import.meta.env.VITE_AGENT_URL ?? 'http://127.0.0.1:8787';

export interface ThreadInfo {
  threadId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadDetail extends ThreadInfo {
  messages: AgentUIMessage[];
}

export const ACTIVE_THREAD_PARAM = 'thread';
export const ACTIVE_RUN_PARAM = 'run';

export function readSearchParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

/** Write a param without losing the rest of the query string. */
export function writeSearchParam(name: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(name, value);
  else url.searchParams.delete(name);
  window.history.replaceState(
    {},
    '',
    `${url.pathname}${url.search}${url.hash}`,
  );
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new Error(`threads: ${response.status}`);
  return (await response.json()) as T;
}

export async function fetchThreads(): Promise<ThreadInfo[]> {
  const body = await readJson<{ threads: ThreadInfo[] }>(
    await fetch(`${AGENT_URL}/threads`, { credentials: 'include' }),
  );
  return body.threads;
}

export async function fetchThread(threadId: string): Promise<ThreadDetail> {
  const response = await fetch(
    `${AGENT_URL}/threads/${encodeURIComponent(threadId)}`,
    { credentials: 'include' },
  );
  // A locally generated id is created lazily by POST /chat on first send, so
  // "no history yet" is an empty thread rather than an error.
  if (response.status === 404) {
    return {
      threadId,
      title: 'New thread',
      createdAt: '',
      updatedAt: '',
      messages: [],
    };
  }
  return readJson<ThreadDetail>(response);
}

/** Create a server-side thread so it appears in the sidebar immediately. */
export async function createThread(title?: string): Promise<ThreadInfo> {
  return readJson<ThreadInfo>(
    await fetch(`${AGENT_URL}/threads`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(title ? { title } : {}),
    }),
  );
}

export interface UseThreads {
  threads: ThreadInfo[];
  activeId: string | null;
  loading: boolean;
  error: string | null;
  select: (threadId: string) => void;
  create: (title?: string) => Promise<ThreadInfo>;
  refresh: () => Promise<void>;
}

/** Lists threads and tracks the active id in the URL (fallback sessionStorage). */
export function useThreads(initialId?: string | null): UseThreads {
  const [threads, setThreads] = useState<ThreadInfo[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialId ?? null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await fetchThreads();
      setThreads(list);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'load failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const fromUrl = readSearchParam(ACTIVE_THREAD_PARAM);
    if (fromUrl) {
      setActiveId(fromUrl);
    } else {
      try {
        const stored = sessionStorage.getItem(ACTIVE_THREAD_PARAM);
        if (stored) {
          setActiveId(stored);
          writeSearchParam(ACTIVE_THREAD_PARAM, stored);
        }
      } catch {
        // Storage may be unavailable; the URL remains authoritative.
      }
    }
    void refresh();
  }, [refresh]);

  const select = useCallback((threadId: string) => {
    setActiveId(threadId);
    writeSearchParam(ACTIVE_THREAD_PARAM, threadId);
    try {
      sessionStorage.setItem(ACTIVE_THREAD_PARAM, threadId);
    } catch {
      // Private browsing may disable storage; the URL is authoritative.
    }
  }, []);

  const create = useCallback(
    async (title?: string) => {
      const thread = await createThread(title);
      setThreads(previous => [thread, ...previous]);
      select(thread.threadId);
      return thread;
    },
    [select],
  );

  return { threads, activeId, loading, error, select, create, refresh };
}

/** Status pill used for a thread whose run is known to be non-terminal. */
export function runStatusFor(active: boolean): RunStatus {
  return active ? 'running' : 'idle';
}
