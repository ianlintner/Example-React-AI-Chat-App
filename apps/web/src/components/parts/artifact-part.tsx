/**
 * Contract `data-artifact` part. The chunk is validated, recorded against the
 * current thread's canvas and shown as a compact chip; opening the chip focuses
 * the canvas (side panel or mobile sheet). Invalid parts render nothing.
 */
import { artifactSchema } from '@agent-chat/contract';
import type { DataMessagePartProps } from '@assistant-ui/react';
import { useArtifactCanvasControl } from '@/components/shell/artifact-canvas';
import { recordArtifact } from '@/components/shell/artifact-store';
import { useEffect } from 'react';

export function ArtifactPart({ data }: DataMessagePartProps<unknown>) {
  const parsed = artifactSchema.safeParse(data);
  const canvas = useArtifactCanvasControl();
  useEffect(() => {
    if (parsed.success) recordArtifact(canvas.threadId, parsed.data);
  }, [canvas.threadId, data, parsed.success]);
  if (!parsed.success) return null;
  const artifact = parsed.data;
  return (
    <button
      type='button'
      data-testid='artifact-part'
      data-artifact-id={artifact.artifactId}
      aria-label={`Open ${artifact.title} v${artifact.version}`}
      onClick={() => canvas.open(artifact.artifactId, artifact.version)}
      className='my-2 inline-flex min-h-11 items-center gap-2 rounded border border-border bg-surface-2 px-3 text-xs hover:bg-accent'
    >
      <span aria-hidden className='font-mono text-signal'>
        ◫
      </span>
      Open {artifact.title} v{artifact.version}
    </button>
  );
}
