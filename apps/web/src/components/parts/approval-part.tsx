import {
  approvalRequestSchema,
  type ApprovalRequest,
} from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';
import {
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
} from '@/components/ai-elements/confirmation';
import {
  ACTIVE_RUN_PARAM,
  AGENT_URL,
  readSearchParam,
} from '@/lib/use-threads';
import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Contract `data-approval-request` part. The stream id is the approval id, so
 * later status writes reconcile in place; a module store also propagates a
 * decision made on one copy to every other copy of the same approval.
 *
 * A terminal status always wins over `pending` (chunks can arrive out of
 * order), and the full payload is rendered verbatim — never truncated.
 */
const statuses = new Map<string, ApprovalRequest['status']>();
const listeners = new Set<() => void>();

function record(id: string, status: ApprovalRequest['status']): void {
  const current = statuses.get(id);
  if (current === status || (status === 'pending' && current)) return;
  statuses.set(id, status);
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type StatusesSnapshot = ReadonlyMap<string, ApprovalRequest['status']>;
let snapshot: StatusesSnapshot = statuses;
function getSnapshot(): StatusesSnapshot {
  if (snapshot !== statuses) snapshot = statuses;
  return snapshot;
}

export interface ApprovalPartProps extends DataMessagePartProps<unknown> {
  /** Test/story seam: the chat run id normally comes from the URL. */
  activeRunId?: string | null;
}

export function ApprovalPart({ data, activeRunId }: ApprovalPartProps) {
  const parsed = approvalRequestSchema.safeParse(data);
  if (!parsed.success) return null;
  const request = parsed.data;
  return <ApprovalCard request={request} activeRunId={activeRunId} />;
}

export function ApprovalCard({
  request,
  activeRunId,
}: {
  request: ApprovalRequest;
  activeRunId?: string | null;
}) {
  const shared = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const status = shared.get(request.approvalId) ?? request.status;
  // Stream chunks are untrusted: keep a terminal status even if a later
  // pending copy of the same part arrives.
  useEffect(() => {
    record(request.approvalId, request.status);
  }, [request.approvalId, request.status]);

  const [busy, setBusy] = useState<false | 'approve' | 'deny'>(false);
  const [error, setError] = useState<string | null>(null);
  const runId =
    request.runId ?? activeRunId ?? readSearchParam(ACTIVE_RUN_PARAM);
  const canDecide = status === 'pending' && !!runId;
  const errorId = `${request.approvalId}-error`;

  async function decide(decision: 'approve' | 'deny'): Promise<void> {
    if (!canDecide || busy) return;
    setBusy(decision);
    setError(null);
    try {
      const response = await fetch(
        `${AGENT_URL}/runs/${encodeURIComponent(runId!)}/approvals/${encodeURIComponent(request.approvalId)}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ decision }),
        },
      );
      if (!response.ok) throw new Error(`decision failed (${response.status})`);
      record(
        request.approvalId,
        decision === 'approve' ? 'approved' : 'denied',
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not send the decision.',
      );
    } finally {
      setBusy(false);
    }
  }

  const approval =
    status === 'approved'
      ? { id: request.approvalId, approved: true as const }
      : { id: request.approvalId, approved: false as const };
  const state =
    status === 'pending'
      ? ('approval-requested' as const)
      : status === 'approved'
        ? ('approval-responded' as const)
        : ('output-denied' as const);

  return (
    <Confirmation
      approval={approval}
      state={state}
      data-testid='approval-part'
      data-approval-id={request.approvalId}
      data-run-id={runId ?? ''}
      data-status={status}
      className='my-2'
    >
      <ConfirmationTitle>
        Approval requested:{' '}
        <span className='font-mono'>{request.toolName}</span> · risk:{' '}
        <span className='font-mono'>{request.risk}</span>
      </ConfirmationTitle>
      <p>{request.summary}</p>
      <p className='text-xs text-fg-muted'>
        Payload sent to the tool (shown in full):
      </p>
      <pre
        data-testid='approval-payload'
        className='max-h-none overflow-x-auto whitespace-pre-wrap break-words rounded border border-border bg-muted p-2 font-mono text-[11px]'
      >
        {JSON.stringify(request.payload, null, 2)}
      </pre>
      {request.expiresAt ? (
        <p className='text-xs text-fg-muted'>Expires at {request.expiresAt}</p>
      ) : null}
      <ConfirmationRequest>
        {runId ? null : (
          <p role='status' className='text-destructive'>
            No run id is available for this approval, so it cannot be answered
            here. Reopen this thread from the run link to decide.
          </p>
        )}
        <ConfirmationActions>
          <ConfirmationAction
            aria-label={`Approve ${request.toolName}`}
            aria-describedby={error ? errorId : undefined}
            disabled={!runId || !!busy}
            onClick={() => void decide('approve')}
          >
            {busy === 'approve' ? 'Approving…' : 'Approve'}
          </ConfirmationAction>
          <ConfirmationAction
            aria-label={`Deny ${request.toolName}`}
            aria-describedby={error ? errorId : undefined}
            disabled={!runId || !!busy}
            onClick={() => void decide('deny')}
          >
            {busy === 'deny' ? 'Denying…' : 'Deny'}
          </ConfirmationAction>
        </ConfirmationActions>
      </ConfirmationRequest>
      <ConfirmationAccepted>
        <p role='status'>Approved — the agent may continue.</p>
      </ConfirmationAccepted>
      <ConfirmationRejected>
        <p role='status'>
          {status === 'expired'
            ? 'Expired — no decision was made.'
            : 'Denied — the agent stopped.'}
        </p>
      </ConfirmationRejected>
      {error ? (
        <p id={errorId} role='alert' className='text-destructive'>
          {error}
        </p>
      ) : null}
    </Confirmation>
  );
}
