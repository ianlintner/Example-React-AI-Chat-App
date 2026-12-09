import { planSchema } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';
import { PlanPreview } from '@/components/plan-preview';

/**
 * Contract `data-plan` part. The assistant-ui part id is the contract's
 * `planId`, so a replan reconciles in place instead of appending a duplicate.
 *
 * Validation is defensive, like `media-artifact-panel.tsx`: the stream is
 * untrusted, so a malformed plan is ignored rather than rendered (or crashed
 * on — `PlanPreview` dereferences `plan.steps`).
 */
export function PlanPart({ data }: DataMessagePartProps<unknown>) {
  const parsed = planSchema.safeParse(data);
  if (!parsed.success) return null;
  const plan = parsed.data;
  return (
    <div data-testid='plan-part' data-plan-id={plan.planId}>
      <PlanPreview plan={plan} />
    </div>
  );
}
