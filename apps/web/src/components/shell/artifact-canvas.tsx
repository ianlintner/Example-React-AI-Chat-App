/**
 * Artifacts canvas: a docked side panel on wide viewports and the shared
 * mobile bottom sheet on narrow ones. One artifact per thread is selected at
 * a time; all stored versions of that artifact remain selectable.
 */
import { useArtifact, useArtifacts, recordArtifact } from './artifact-store';
import { SafeArtifactBody } from './artifact-content';
import { MobileSheet } from './mobile-sheet';
import { useFocusTrap } from './use-focus-trap';
import type { Artifact } from '@agent-chat/contract';
import {
  useEffect,
  useId,
  useRef,
  useState,
  createContext,
  useContext,
} from 'react';

/** Context bridges the inline chip (inside assistant-ui) to the shell canvas. */
export const NOOP_ARTIFACT_CANVAS: ArtifactCanvasState = {
  threadId: '',
  selectedId: null,
  version: null,
  open: () => {},
  close: () => {},
  selectVersion: () => {},
};
export const ArtifactCanvasContext =
  createContext<ArtifactCanvasState>(NOOP_ARTIFACT_CANVAS);

export function useArtifactCanvasControl(): ArtifactCanvasState {
  return useContext(ArtifactCanvasContext);
}

export interface ArtifactCanvasState {
  threadId: string;
  selectedId: string | null;
  version: number | null;
  open: (artifactId: string, version?: number) => void;
  close: () => void;
  selectVersion: (version: number) => void;
}

/** Canvas state lives in AppShell so inline chips can open/focus the panel. */
export function useArtifactCanvas(threadId: string): ArtifactCanvasState {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const open = (artifactId: string, requested?: number) => {
    setSelectedId(artifactId);
    setVersion(requested ?? null);
  };
  const close = () => {
    setSelectedId(null);
    setVersion(null);
  };
  useEffect(() => {
    setSelectedId(null);
    setVersion(null);
  }, [threadId]);
  return {
    threadId,
    selectedId,
    version,
    open,
    close,
    selectVersion: setVersion,
  };
}

/** One source of truth for which surface owns the focus trap. */
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 1023px)').matches,
  );
  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)');
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return narrow;
}

function CanvasBody({
  threadId,
  selectedId,
  version,
  selectVersion,
}: {
  threadId: string;
  selectedId: string;
  version: number | null;
  selectVersion: (version: number) => void;
}) {
  const entry = useArtifact(threadId, selectedId);
  const latest = entry?.versions[0];
  const current =
    entry?.versions.find(item => item.version === version) ?? latest;
  if (!entry || !current) {
    return (
      <p data-testid='artifact-canvas-empty' className='text-sm text-fg-muted'>
        This artifact is no longer available.
      </p>
    );
  }
  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <span
          data-testid='artifact-version'
          className='rounded border border-border px-2 py-0.5 font-mono text-xs'
        >
          v{current.version}
          {current.version !== latest?.version ? ' (earlier)' : ''}
        </span>
        {entry.versions.map(item => (
          <button
            key={item.version}
            type='button'
            aria-pressed={item.version === current.version}
            onClick={() => selectVersion(item.version)}
            className={`min-h-11 rounded border px-2 text-xs ${item.version === current.version ? 'border-signal bg-accent' : 'border-border hover:bg-surface-2'}`}
          >
            v{item.version}
          </button>
        ))}
        <span className='text-xs text-fg-muted'>
          {entry.versions.length} version
          {entry.versions.length === 1 ? '' : 's'}
        </span>
      </div>
      <SafeArtifactBody data={current} />
    </div>
  );
}

function ArtifactList({
  threadId,
  state,
}: {
  threadId: string;
  state: ArtifactCanvasState;
}) {
  const list = useArtifacts(threadId);
  if (list.length < 2) return null;
  return (
    <nav
      aria-label='Other artifacts'
      className='mt-4 space-y-1 border-t border-border pt-3'
    >
      {list.map(entry => {
        const artifact: Artifact | undefined = entry.versions[0];
        return (
          <button
            key={entry.artifactId}
            type='button'
            onClick={() => state.open(entry.artifactId)}
            aria-current={
              state.selectedId === entry.artifactId ? 'true' : undefined
            }
            className='block w-full truncate rounded px-2 py-2 text-left text-xs hover:bg-surface-2'
          >
            {artifact?.title} · v{artifact?.version}
          </button>
        );
      })}
    </nav>
  );
}

/** Desktop panel: its own focus trap; Escape closes and focus returns. */
function DesktopPanel({
  threadId,
  state,
  titleId,
}: {
  threadId: string;
  state: ArtifactCanvasState;
  titleId: string;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useFocusTrap(true, panelRef);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') state.close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.close]);
  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      data-testid='artifact-canvas'
      role='complementary'
      aria-labelledby={titleId}
      className='w-80 shrink-0 overflow-y-auto border-l border-border bg-surface p-3'
    >
      <div className='mb-3 flex items-center justify-between gap-2'>
        <h2 id={titleId} className='truncate text-sm font-semibold'>
          Artifacts
        </h2>
        <button
          type='button'
          aria-label='Close artifacts canvas'
          onClick={state.close}
          className='min-h-11 min-w-11 rounded border border-border hover:bg-surface-2'
        >
          ✕
        </button>
      </div>
      <CanvasBody
        threadId={threadId}
        selectedId={state.selectedId!}
        version={state.version}
        selectVersion={state.selectVersion}
      />
      <ArtifactList threadId={threadId} state={state} />
    </aside>
  );
}

export function ArtifactCanvas({
  threadId,
  state,
}: {
  threadId: string;
  state: ArtifactCanvasState;
}) {
  const titleId = useId();
  const narrow = useNarrow();
  const open = !!state.selectedId;

  return (
    <>
      {open && !narrow ? (
        <DesktopPanel threadId={threadId} state={state} titleId={titleId} />
      ) : null}
      {open && narrow ? (
        <MobileSheet open onClose={state.close} title='Artifacts'>
          <CanvasBody
            threadId={threadId}
            selectedId={state.selectedId!}
            version={state.version}
            selectVersion={state.selectVersion}
          />
          <ArtifactList threadId={threadId} state={state} />
        </MobileSheet>
      ) : null}
    </>
  );
}

/** Records a contract-valid part without throwing on bad stream data. */
export function acceptArtifact(threadId: string, data: unknown): void {
  recordArtifact(threadId, data);
}
