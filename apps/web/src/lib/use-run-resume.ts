/**
 * Resume a chat run after a reload using the server's real replay endpoint.
 *
 * POST /chat returns its run id in `x-run-id`; that is a *chat* run, stored by
 * ThreadStore, not a goal run from POST /runs. The matching resume route is
 * GET /chat/:runId/stream?from=0, which replays the buffered UI-message
 * chunks. Reading it to completion also tells us the run finished, so the
 * header/status no longer stays "Resuming" for the rest of the page life.
 *
 * In memory mode (no DATABASE_URL/REDIS_URL) the buffer lives in the agent
 * process: a reload while that process lives re-attaches; a restart loses it.
 */
import {
  ACTIVE_RUN_PARAM,
  AGENT_URL,
  readSearchParam,
  writeSearchParam,
} from '@/lib/use-threads';
import type { AgentUIMessageChunk } from '@agent-chat/contract';
import { useCallback, useEffect, useState } from 'react';

/** Contract data parts we re-render in the resume panel (ticket 1 renderers). */
export interface ReplayPart {
  id: string;
  name: string;
  data: unknown;
}

export interface ChatRunSnapshot {
  runId: string;
  parts: ReplayPart[];
  text: string;
  status: 'running' | 'completed' | 'failed';
}

export interface ResumeState {
  runId: string | null;
  snapshot: ChatRunSnapshot | null;
  /** True while the replay stream is open (i.e. the run may still be live). */
  resumable: boolean;
  clear: () => void;
}

/** Parse one SSE frame from the AI SDK UI message stream. */
function parseFrame(frame: string): AgentUIMessageChunk | null {
  const line = frame
    .split('\n')
    .find(candidate => candidate.startsWith('data: '));
  if (!line) return null;
  const raw = line.slice(6);
  if (raw === '[DONE]') return null;
  try {
    return JSON.parse(raw) as AgentUIMessageChunk;
  } catch {
    return null;
  }
}

/**
 * Read GET /chat/:runId/stream?from=0 until the server ends the stream. The
 * replay buffers every emitted chunk and closes only when finishRun runs, so
 * a single reader both renders progress and observes terminal status.
 */
export async function replayChatRun(
  runId: string,
  onChunk: (chunk: AgentUIMessageChunk) => void,
  signal?: AbortSignal,
): Promise<ChatRunSnapshot> {
  const response = await fetch(
    `${AGENT_URL}/chat/${encodeURIComponent(runId)}/stream?from=0`,
    { credentials: 'include', signal },
  );
  if (!response.ok || !response.body) {
    throw new Error(`replay: ${response.status}`);
  }
  const snapshot: ChatRunSnapshot = {
    runId,
    parts: [],
    text: '',
    status: 'running',
  };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const chunk = parseFrame(frame);
        if (chunk) {
          onChunk(chunk);
          collect(snapshot, chunk);
        }
        boundary = buffer.indexOf('\n\n');
      }
    }
  } catch (error) {
    if (signal?.aborted) return snapshot;
    snapshot.status = 'failed';
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (snapshot.status === 'running') snapshot.status = 'completed';
  return snapshot;
}

function collect(snapshot: ChatRunSnapshot, chunk: AgentUIMessageChunk): void {
  const typed = chunk as {
    type: string;
    id?: string;
    name?: string;
    data?: unknown;
    delta?: string;
    finishReason?: string;
  };
  if (typed.type === 'text-delta' && typed.delta) {
    snapshot.text += typed.delta;
  }
  if (
    typed.type === 'data-plan' ||
    typed.type === 'data-step' ||
    typed.type === 'data-citation' ||
    typed.type === 'data-approval-request' ||
    typed.type === 'data-route-decision'
  ) {
    snapshot.parts = [
      ...snapshot.parts,
      {
        id: typed.id ?? `${typed.type}_${snapshot.parts.length}`,
        name: typed.type.slice(5),
        data: typed.data,
      },
    ];
  }
  if (typed.type === 'finish' && typed.finishReason === 'error') {
    snapshot.status = 'failed';
  }
}

/**
 * Reads `?run=` on mount (only when it belongs to the selected thread),
 * replays the real chat run, and clears the param when the stream ends.
 */
export function useRunResume(threadId?: string | null): ResumeState {
  const [runId, setRunId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<ChatRunSnapshot | null>(null);
  const [resumable, setResumable] = useState(false);

  useEffect(() => {
    const fromUrl = readSearchParam(ACTIVE_RUN_PARAM);
    const runThread = readSearchParam('resumeThread');
    // A stale run from another thread must not hijack this one. A functional
    // update keeps the id stable when the thread effect re-runs, so an
    // in-flight replay is not restarted.
    setRunId(current =>
      fromUrl && (!threadId || runThread === threadId)
        ? (current ?? fromUrl)
        : null,
    );
    setSnapshot(null);
  }, [threadId]);

  useEffect(() => {
    if (!runId) {
      setResumable(false);
      return;
    }
    const controller = new AbortController();
    let live = true;
    setResumable(true);
    setSnapshot({
      runId,
      parts: [],
      text: '',
      status: 'running',
    });
    void replayChatRun(
      runId,
      chunk => {
        if (!live) return;
        setSnapshot(current => {
          if (!current) return current;
          const next: ChatRunSnapshot = {
            ...current,
            parts: [...current.parts],
          };
          collect(next, chunk);
          return next;
        });
      },
      controller.signal,
    )
      .then(result => {
        if (!live) return;
        setSnapshot(result);
      })
      .catch(error => {
        if (!live) return;
        setSnapshot(null);
      })
      .finally(() => {
        if (!live) return;
        setResumable(false);
        writeSearchParam(ACTIVE_RUN_PARAM, null);
        writeSearchParam('resumeThread', null);
        setRunId(null);
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [runId]);

  const clear = useCallback(() => {
    writeSearchParam(ACTIVE_RUN_PARAM, null);
    writeSearchParam('resumeThread', null);
    setRunId(null);
    setSnapshot(null);
    setResumable(false);
  }, []);

  return { runId, snapshot, resumable, clear };
}

/** Remember the chat run id returned by POST /chat for its thread. */
export function rememberRun(runId: string | null, threadId: string): void {
  writeSearchParam(ACTIVE_RUN_PARAM, runId);
  writeSearchParam('resumeThread', threadId);
}
