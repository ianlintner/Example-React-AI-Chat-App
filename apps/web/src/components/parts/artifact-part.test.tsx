import {
  artifactFixture,
  invalidPartFixtures,
} from '@agent-chat/contract/fixtures';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ArtifactCanvasContext,
  type ArtifactCanvasState,
} from '@/components/shell/artifact-canvas';
import { ArtifactPart } from './artifact-part';

afterEach(cleanup);

const open = vi.fn();
const control: ArtifactCanvasState = {
  threadId: 'thr_part',
  selectedId: null,
  version: null,
  open,
  close: vi.fn(),
  selectVersion: vi.fn(),
};

const part = (data: unknown) => ({
  type: 'data' as const,
  name: 'artifact',
  id: 'art_001',
  data,
  status: { type: 'complete' as const },
});

describe('ArtifactPart', () => {
  it('shows a compact chip and opens the canvas on click', () => {
    open.mockClear();
    render(
      <ArtifactCanvasContext.Provider value={control}>
        <ArtifactPart {...part(artifactFixture)} />
      </ArtifactCanvasContext.Provider>,
    );
    const chip = screen.getByTestId('artifact-part');
    expect(chip.textContent).toContain(
      'Open Local vector database recommendation v1',
    );
    fireEvent.click(chip);
    expect(open).toHaveBeenCalledWith('art_001', 1);
  });

  it('renders nothing for an invalid part', () => {
    const { container } = render(
      <ArtifactCanvasContext.Provider value={control}>
        <ArtifactPart {...part(invalidPartFixtures.artifact)} />
      </ArtifactCanvasContext.Provider>,
    );
    expect(container.textContent).toBe('');
  });
});
