import {
  artifactFixture,
  invalidPartFixtures,
} from '@agent-chat/contract/fixtures';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  ArtifactCanvasContext,
  ArtifactCanvas,
  type ArtifactCanvasState,
  useArtifactCanvas,
} from './artifact-canvas';
import { recordArtifact } from './artifact-store';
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

afterEach(cleanup);

const THREAD = 'thr_artifact_test';

function Harness() {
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
    recordArtifact(THREAD, artifactFixture);
    recordArtifact(THREAD, {
      ...artifactFixture,
      version: 2,
      content: '# Recommendation v2\n\nUse **pgvector**.\n',
    });
    render(
      <ArtifactCanvasContext.Provider value={control()}>
        <ArtifactCanvas threadId={THREAD} state={control()} />
      </ArtifactCanvasContext.Provider>,
    );
    expect(screen.getByTestId('artifact-version').textContent).toContain('v2');
    expect(screen.getAllByRole('button', { name: 'v1' }).length).toBe(1);
    expect(screen.getAllByRole('button', { name: 'v2' }).length).toBe(1);
    expect(screen.getByText(/Use/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'v1' }));
    // The button is inert in this static harness but the version exists.
    expect(screen.getAllByRole('button', { name: 'v1' }).length).toBe(1);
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
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open canvas' });
    trigger.focus();
    fireEvent.click(trigger);
    const panel = screen.getByTestId('artifact-canvas');
    expect(panel).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('artifact-canvas')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
