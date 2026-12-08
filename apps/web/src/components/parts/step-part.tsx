import type { Step } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';
import { statusLabel } from './plan-part';

/**
 * Contract `data-step` part. When a plan is present its status is already
 * rendered by PlanPart; the stream id is the step id, so a later write of the
 * same step reconciles that row in place. A standalone step gets a compact
 * status row instead of a second plan card.
 */
export function StepPart({ data }: DataMessagePartProps<Step>) {
  const status = data.status as Step['status'];
  return (
    <div
      data-testid='step-part'
      data-step-id={data.stepId}
      data-plan-id={data.planId ?? ''}
      data-status={status}
      className='my-1 flex flex-wrap items-baseline gap-2 rounded border border-border bg-muted px-2 py-1 font-mono text-[11px] tabular-nums text-fg-muted'
    >
      <span className='text-fg'>{statusLabel[status]}</span>
      <span>attempt {data.attempt}</span>
      {data.summary && <span className='font-sans'>{data.summary}</span>}
      {data.error && <span className='text-destructive'>{data.error}</span>}
    </div>
  );
}
