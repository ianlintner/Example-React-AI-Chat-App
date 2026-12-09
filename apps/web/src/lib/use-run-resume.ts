/**
 * Resume an in-flight goal run after a reload. The run id is stored in the
 * URL so a reload can ask `GET /runs/:runId` whether the run is still live.
 * Non-terminal runs render their checkpointed plan/steps with the same
 * contract data-part renderers the live stream uses (ticket 1).
 */
import {
  ACTIVE_RUN_PARAM,
  AGENT_URL,
  readSearchParam,
  writeSearchParam,
} from '@/lib/use-threads';
import { useCallback, useEffect, useState } from 'react';

/** Subset of the agent's goal-run checkpoint persisted by `/runs/:runId`. */
export interface GoalRunRecord {
  runId: string;
  threadId: string;
  status: string;
  goal: string;
  plan?: {
    planId: string;
    goal: string;
    revision: number;
    steps: Array<{
      stepId: string;
      title: string;
      successPredicate: string;
      status: string;
    }>;
  };
  checkpoints: Array<{
    stepId: string;
    status: string;
    attempt: number;
    summary?: string;
    error?: string;
  }>;
  updatedAt: string;
}

export const TERMINAL_STATUSES = new Set(['completed', 'failed', 'canceled']);

export interface ResumeState {
  runId: string | null;
  run: GoalRunRecord | null;
  /** True while the first GET is outstanding. */
  checking: boolean;
  /** Non-terminal run: the live stream can be re-attached. */
  resumable: boolean;
  clear: () => void;
}

async function fetchRun(runId: string): Promise<GoalRunRecord | null> {
  const response = await fetch(
    `${AGENT_URL}/runs/${encodeURIComponent(runId)}`,
    { credentials: 'include' },
  );
  if (!response.ok) return null;
  const body = (await response.json()) as { run: GoalRunRecord };
  return body.run;
}

/**
 * Reads `?run=` on mount, probes the run, and keeps it when non-terminal.
 * A missing/terminal run is cleared so later reloads don't keep probing.
 */
export function useRunResume(initialRunId?: string | null): ResumeState {
  const [runId, setRunId] = useState<string | null>(initialRunId ?? null);
  const [run, setRun] = useState<GoalRunRecord | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!runId) {
      const fromUrl = readSearchParam(ACTIVE_RUN_PARAM);
      if (fromUrl) setRunId(fromUrl);
    }
  }, [runId]);

  useEffect(() => {
    if (!runId) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    void fetchRun(runId)
      .then(record => {
        if (cancelled) return;
        if (!record || TERMINAL_STATUSES.has(record.status)) {
          writeSearchParam(ACTIVE_RUN_PARAM, null);
          setRunId(null);
          setRun(null);
        } else {
          setRun(record);
        }
      })
      .catch(() => {
        if (cancelled) return;
        writeSearchParam(ACTIVE_RUN_PARAM, null);
        setRunId(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runId]);

  const clear = useCallback(() => {
    writeSearchParam(ACTIVE_RUN_PARAM, null);
    setRunId(null);
    setRun(null);
  }, []);

  return {
    runId,
    run,
    checking,
    resumable: Boolean(run && runId && !TERMINAL_STATUSES.has(run.status)),
    clear,
  };
}

/** Remember the run id returned by `/chat` so a reload can re-attach. */
export function rememberRun(runId: string | null): void {
  writeSearchParam(ACTIVE_RUN_PARAM, runId);
}
