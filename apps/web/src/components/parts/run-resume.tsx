import type { ReplayPart, ChatRunSnapshot } from '@/lib/use-run-resume';
import { ApprovalPart } from './approval-part';
import { RouteDecisionChip } from '@/components/RouteDecisionChip';
import { CitationPart } from './citation-part';
import { PlanPart } from './plan-part';
import { StepPart } from './step-part';

/**
 * Replayed chat-run progress after a reload. It uses the same contract data
 * renderers as the live stream, so the resumed view shows the very same
 * plan/step/citation payloads rather than a bespoke progress panel.
 */
export function RunResume({
  snapshot,
  live,
}: {
  snapshot: ChatRunSnapshot;
  live: boolean;
}) {
  return (
    <section
      aria-label='Resumed run progress'
      data-testid='run-resume'
      data-run-id={snapshot.runId}
      data-resume-status={live ? 'running' : snapshot.status}
      className='m-3 rounded-lg border border-signal/40 bg-surface p-3 text-sm'
    >
      <p className='font-mono text-[11px] text-fg-muted'>
        {live ? 'Resuming' : 'Resumed'} run {snapshot.runId} ·{' '}
        {live ? 'running' : snapshot.status}
      </p>
      {snapshot.parts.length ? (
        snapshot.parts.map(part => (
          <ResumePart key={part.id} part={part} runId={snapshot.runId} />
        ))
      ) : (
        <p className='my-1 text-fg-muted'>Replaying run…</p>
      )}
      {snapshot.text ? (
        <p data-testid='run-resume-text' className='my-1'>
          {snapshot.text}
        </p>
      ) : null}
    </section>
  );
}

function ResumePart({ part, runId }: { part: ReplayPart; runId: string }) {
  const props = {
    type: 'data' as const,
    name: part.name,
    status: { type: 'complete' as const },
    data: part.data,
  };
  switch (part.name) {
    case 'approval-request':
      return <ApprovalPart {...props} activeRunId={runId} />;
    case 'plan':
      return <PlanPart {...props} />;
    case 'step':
      return <StepPart {...props} />;
    case 'citation':
      return <CitationPart {...props} />;
    case 'route-decision':
      return <RouteDecisionChip {...props} data={part.data as never} />;
    default:
      return null;
  }
}
