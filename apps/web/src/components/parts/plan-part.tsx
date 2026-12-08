import type { Plan, StepStatus } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';
import { PlanPreview } from '@/components/plan-preview';

export const statusLabel: Record<StepStatus, string> = {
  pending: 'pending',
  running: 'running',
  succeeded: 'done',
  failed: 'failed',
  skipped: 'skipped',
  'awaiting-approval': 'needs approval',
};

/**
 * Contract `data-plan` part. The assistant-ui part id is the contract's
 * `planId`, so a replan reconciles in place instead of appending a duplicate.
 */
export function PlanPart({ data }: DataMessagePartProps<Plan>) {
  return (
    <div data-testid='plan-part' data-plan-id={data.planId}>
      <PlanPreview plan={data} />
    </div>
  );
}
