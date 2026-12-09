import type { GoalRunRecord } from '@/lib/use-run-resume';
import { PlanPart } from './plan-part';
import { StepPart } from './step-part';

/**
 * Checkpoint view for a resumed run. It uses the exact same data-part
 * components as the live stream, so a reload shows the same plan/step/citation
 * contract payloads rather than a bespoke progress UI.
 */
export function RunResume({ run }: { run: GoalRunRecord }) {
  return (
    <section
      aria-label='Resumed run progress'
      data-testid='run-resume'
      data-run-id={run.runId}
      className='m-3 rounded-lg border border-signal/40 bg-surface p-3 text-sm'
    >
      <p className='font-mono text-[11px] text-fg-muted'>
        Resuming run {run.runId} · {run.status}
      </p>
      <p className='mt-1'>{run.goal}</p>
      {run.plan ? (
        <PlanPart
          type='data'
          name='plan'
          status={{ type: 'complete' }}
          data={run.plan}
        />
      ) : (
        <p className='my-1 text-fg-muted'>Planning…</p>
      )}
      {run.checkpoints.map(checkpoint => (
        <StepPart
          key={checkpoint.stepId}
          type='data'
          name='step'
          status={{ type: 'complete' }}
          data={{
            stepId: checkpoint.stepId,
            planId: run.plan?.planId,
            status: checkpoint.status as
              | 'pending'
              | 'running'
              | 'succeeded'
              | 'failed'
              | 'skipped'
              | 'awaiting-approval',
            attempt: checkpoint.attempt,
            ...(checkpoint.summary ? { summary: checkpoint.summary } : {}),
            ...(checkpoint.error ? { error: checkpoint.error } : {}),
          }}
        />
      ))}
    </section>
  );
}
