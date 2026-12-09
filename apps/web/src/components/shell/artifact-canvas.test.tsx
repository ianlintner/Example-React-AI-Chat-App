import {
  artifactFixture,
  invalidPartFixtures,
} from '@agent-chat/contract/fixtures';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { useEffect } from 'react';
import {
  ArtifactCanvasContext,
  ArtifactCanvas,
  type ArtifactCanvasState,
  useArtifactCanvas,
  useArtifactCanvasControl,
} from './artifact-canvas';
import { recordArtifact, clearArtifacts } from './artifact-store';
import { SafeArtifactBody } from './artifact-content';

beforeAll(() => {
  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
  }
});

afterEach(() => {
  cleanup();
  clearArtifacts(THREAD);
  clearArtifacts('thr_other');
});

const THREAD = 'thr_artifact_test';

function StatefulHarness() {
  const state = useArtifactCanvas(THREAD);
  return (
    <>
      <button type='button' onClick={() => state.open('art_001')}>
        Open canvas
      </button>
      <ArtifactCanvasContext.Provider value={state}>
        <ArtifactCanvas threadId={THREAD} state={state} />
      </ArtifactCanvasContext.Provider>
    </>
  );
}

function control(
  state: Partial<ArtifactCanvasState> = {},
): ArtifactCanvasState {
  return {
    threadId: THREAD,
    selectedId: 'art_001',
    version: null,
    open: () => {},
    close: () => {},
    selectVersion: () => {},
    ...state,
  };
}

describe('artifact store', () => {
  it('replaces a version in place and keeps earlier versions selectable', () => {
    render(<StatefulHarness />);
    // Parts are recorded by the inline chip after the shell has mounted.
    recordArtifact(THREAD, artifactFixture);
    recordArtifact(THREAD, {
      ...artifactFixture,
      version: 2,
      content: '# Recommendation v2\n\nUse **pgvector**.\n',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open canvas' }));
    const panel = screen.getByTestId('artifact-canvas');
    expect(screen.getByTestId('artifact-version').textContent).toContain('v2');
    expect(screen.getAllByRole('button', { name: 'v1' }).length).toBe(1);
    expect(screen.getAllByRole('button', { name: 'v2' }).length).toBe(1);
    expect(
      within(panel).getByTestId('artifact-markdown').textContent,
    ).not.toContain('cite_001');
    fireEvent.click(within(panel).getByRole('button', { name: 'v1' }));
    expect(screen.getByTestId('artifact-version').textContent).toContain('v1');
    expect(
      within(panel).getByTestId('artifact-markdown').textContent,
    ).toContain('cite_001');
    fireEvent.click(within(panel).getByRole('button', { name: 'v2' }));
    expect(screen.getByTestId('artifact-version').textContent).toContain('v2');
  });

  it('does not leak artifacts that share an id across threads', () => {
    recordArtifact(THREAD, artifactFixture);
    recordArtifact('thr_other', {
      ...artifactFixture,
      version: 3,
      content: '# From another thread\n',
    });
    // The bug previously matched the other thread's entry by its artifactId.
    const state = control();
    const { unmount } = render(
      <ArtifactCanvas threadId={THREAD} state={state} />,
    );
    expect(screen.queryByText('From another thread')).toBeNull();
    unmount();
    recordArtifact(THREAD, {
      ...artifactFixture,
      artifactId: 'art_shared',
      title: 'Shared id',
    });
    recordArtifact('thr_other', {
      ...artifactFixture,
      artifactId: 'art_shared',
      version: 4,
      title: 'Other shared id',
    });
    render(<ArtifactCanvas threadId={THREAD} state={state} />);
    // Other artifacts includes the current one, but never the foreign entry.
    const nav = screen.getByRole('navigation', { name: 'Other artifacts' });
    expect(within(nav).queryByText(/Other shared id/)).toBeNull();
  });

  it('keeps artifacts recorded by history chips while the shell mounts', () => {
    // Mirrors live-chat: child part effects run before the parent shell
    // effect. Replaying a saved thread must not erase its own artifacts.
    function SeededChip() {
      const canvas = useArtifactCanvasControl();
      useEffect(() => {
        recordArtifact(canvas.threadId, artifactFixture);
      }, [canvas.threadId]);
      return (
        <button
          type='button'
          onClick={() => canvas.open(artifactFixture.artifactId)}
        >
          Seeded chip
        </button>
      );
    }
    function SeededHarness() {
      const state = useArtifactCanvas(THREAD);
      return (
        <ArtifactCanvasContext.Provider value={state}>
          <SeededChip />
          <ArtifactCanvas threadId={THREAD} state={state} />
        </ArtifactCanvasContext.Provider>
      );
    }
    render(<SeededHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Seeded chip' }));
    expect(screen.getByTestId('artifact-markdown')).toBeTruthy();
  });

  it('rejects invalid payloads without throwing', () => {
    recordArtifact(THREAD, invalidPartFixtures.artifact);
    render(<SafeArtifactBody data={invalidPartFixtures.artifact} />);
    expect(screen.getByTestId('artifact-fallback')).toBeTruthy();
  });
});

describe('artifact kinds', () => {
  it('renders sanitized markdown for report and markdown', () => {
    for (const kind of ['report', 'markdown'] as const) {
      const { unmount } = render(
        <SafeArtifactBody data={{ ...artifactFixture, kind }} />,
      );
      expect(screen.getByTestId('artifact-markdown')).toBeTruthy();
      expect(screen.getByText('Recommendation')).toBeTruthy();
      expect(screen.getByText('pgvector')).toBeTruthy();
      unmount();
    }
  });

  it('renders code with its language label', () => {
    render(
      <SafeArtifactBody
        data={{
          ...artifactFixture,
          kind: 'code',
          language: 'ts',
          content: 'const x = 1;',
        }}
      />,
    );
    expect(screen.getByTestId('artifact-code').textContent).toContain('ts');
    expect(screen.getByText('const x = 1;')).toBeTruthy();
  });

  it('renders a JSON table with column headers', () => {
    render(
      <SafeArtifactBody
        data={{
          ...artifactFixture,
          kind: 'table',
          content: '[{"name":"a","score":1},{"name":"b","score":2}]',
        }}
      />,
    );
    expect(screen.getByTestId('artifact-table')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'name' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'b' })).toBeTruthy();
  });

  it('falls back safely for a malformed table', () => {
    render(
      <SafeArtifactBody
        data={{ ...artifactFixture, kind: 'table', content: '{' }}
      />,
    );
    expect(screen.getByTestId('artifact-table-invalid')).toBeTruthy();
  });

  it('renders media with the shared attachment renderer', () => {
    render(
      <SafeArtifactBody
        data={{
          ...artifactFixture,
          kind: 'media',
          attachments: [
            {
              id: 'm1',
              type: 'image',
              url: 'https://example.com/a.png',
              alt: 'A poster',
            },
          ],
        }}
      />,
    );
    expect(screen.getByTestId('media-attachments')).toBeTruthy();
    expect(screen.getByAltText('A poster')).toBeTruthy();
  });

  it('shows a safe placeholder for mcp-app resources (no host yet)', () => {
    render(
      <SafeArtifactBody
        data={{ ...artifactFixture, kind: 'mcp-app', uri: 'ui://tools/dice' }}
      />,
    );
    expect(screen.getByTestId('artifact-mcp-placeholder')).toBeTruthy();
    expect(screen.queryByTitle('MCP App')).toBeNull();
  });

  it('falls back for unknown kinds and invalid data', () => {
    const { unmount } = render(
      <SafeArtifactBody data={{ ...artifactFixture, kind: 'unknown' }} />,
    );
    expect(screen.getByTestId('artifact-fallback')).toBeTruthy();
    unmount();
    render(<SafeArtifactBody data={null} />);
    expect(screen.getByTestId('artifact-fallback')).toBeTruthy();
  });
});

describe('canvas interactions', () => {
  it('opens from a trigger, closes on Escape and restores focus', () => {
    render(<StatefulHarness />);
    const trigger = screen.getByRole('button', { name: 'Open canvas' });
    trigger.focus();
    fireEvent.click(trigger);
    const panel = screen.getByTestId('artifact-canvas');
    expect(panel).toBeTruthy();
    // Escape outside the non-modal panel must not close it.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('artifact-canvas')).toBeTruthy();
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByTestId('artifact-canvas')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('lets Tab leave the non-modal desktop panel', () => {
    render(<StatefulHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open canvas' }));
    const panel = screen.getByTestId('artifact-canvas');
    const close = within(panel).getByRole('button', {
      name: 'Close artifacts canvas',
    });
    close.focus();
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: 'Tab' });
    // No modal trap is installed: the browser is free to move focus onward.
    expect(panel.getAttribute('aria-modal')).toBeNull();
  });
});
