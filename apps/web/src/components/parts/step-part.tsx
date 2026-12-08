import { stepSchema } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';
import { statusLabel } from './step-status';

/**
 * Contract `data-step` part. When a plan is present its status is already
 * rendered by PlanPart; the stream id is the step id, so a later write of the
 * same step reconciles that row in place. A standalone step gets a compact
 * status row instead of a second plan card.
 *
 * The payload is schema-validated before render, so `status` is always one the
 * contract defines and `statusLabel` always has an entry.
 */
export function StepPart({ data }: DataMessagePartProps<unknown>) {
  const parsed = stepSchema.safeParse(data);
  if (!parsed.success) return null;
  const step = parsed.data;
  return (
    <div
      data-testid='step-part'
      data-step-id={step.stepId}
      data-plan-id={step.planId ?? ''}
      data-status={step.status}
      className='my-1 flex flex-wrap items-baseline gap-2 rounded border border-border bg-muted px-2 py-1 font-mono text-[11px] tabular-nums text-fg-muted'
    >
      <span className='text-fg'>{statusLabel[step.status]}</span>
      <span>attempt {step.attempt}</span>
      {step.summary && <span className='font-sans'>{step.summary}</span>}
      {step.error && <span className='text-destructive'>{step.error}</span>}
    </div>
  );
}
