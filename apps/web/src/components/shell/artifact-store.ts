/**
 * Per-thread artifact registry. Every `data-artifact` chunk is validated
 * before it enters the store; later versions of the same artifactId replace
 * earlier ones in place, and every version stays selectable in the canvas.
 * A module store (like the approval card store) lets the inline chip and the
 * canvas stay in sync without prop drilling through assistant-ui.
 */
import { artifactSchema, type Artifact } from '@agent-chat/contract';
import { useSyncExternalStore } from 'react';

export interface ArtifactEntry {
  readonly artifactId: string;
  readonly versions: readonly Artifact[];
}

let entries = new Map<string, ArtifactEntry>();
const listeners = new Set<() => void>();

export function recordArtifact(threadId: string, data: unknown): void {
  const parsed = artifactSchema.safeParse(data);
  if (!parsed.success) return;
  const artifact = parsed.data;
  const key = `${threadId}\u0000${artifact.artifactId}`;
  const previous = entries.get(key);
  const versions =
    previous?.versions.filter(v => v.version !== artifact.version) ?? [];
  const next = [...versions, artifact].sort((a, b) => b.version - a.version);
  if (
    previous &&
    previous.versions.length === next.length &&
    previous.versions.every((v, i) => v === next[i])
  ) {
    return;
  }
  entries = new Map(entries).set(key, {
    artifactId: artifact.artifactId,
    versions: next,
  });
  listeners.forEach(listener => listener());
}

/** Clears one thread's artifacts when its runtime is replaced. */
export function clearArtifacts(threadId: string): void {
  const next = new Map(entries);
  let changed = false;
  for (const key of next.keys()) {
    if (key.startsWith(`${threadId}\u0000`)) {
      next.delete(key);
      changed = true;
    }
  }
  if (!changed) return;
  entries = next;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ReadonlyMap<string, ArtifactEntry> {
  return entries;
}

export function useArtifacts(threadId: string): readonly ArtifactEntry[] {
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const prefix = `${threadId}\u0000`;
  return [...all.entries()]
    .filter(([key]) => key.startsWith(prefix))
    .map(([, entry]) => entry);
}

export function useArtifact(
  threadId: string,
  artifactId: string | null,
): ArtifactEntry | undefined {
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return artifactId ? all.get(`${threadId}\u0000${artifactId}`) : undefined;
}
