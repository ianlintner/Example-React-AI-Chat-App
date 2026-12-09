import { artifactFixture } from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ArtifactCanvasContext,
  type ArtifactCanvasState,
} from './artifact-canvas';
import { recordArtifact } from './artifact-store';
import { ArtifactCanvas } from './artifact-canvas';

const THREAD = 'thr_story';
recordArtifact(THREAD, artifactFixture);
recordArtifact(THREAD, {
  ...artifactFixture,
  version: 2,
  content: '# Recommendation v2\n\nUse **pgvector** for production.\n',
});

const control: ArtifactCanvasState = {
  threadId: THREAD,
  selectedId: artifactFixture.artifactId,
  version: null,
  open: () => {},
  close: () => {},
  selectVersion: () => {},
};

const meta: Meta = {
  title: 'Shell/ArtifactCanvas',
  render: () => (
    <div className='h-dvh bg-bg text-fg'>
      <ArtifactCanvasContext.Provider value={control}>
        <ArtifactCanvas threadId={THREAD} state={control} />
      </ArtifactCanvasContext.Provider>
    </div>
  ),
};
export default meta;

export const Report: StoryObj = {};

export const Code: StoryObj = {
  render: () => {
    const id = 'art_code';
    recordArtifact(THREAD, {
      ...artifactFixture,
      artifactId: id,
      kind: 'code',
      language: 'ts',
      content: 'const answer = 42;',
    });
    return (
      <ArtifactCanvasContext.Provider value={{ ...control, selectedId: id }}>
        <ArtifactCanvas
          threadId={THREAD}
          state={{ ...control, selectedId: id }}
        />
      </ArtifactCanvasContext.Provider>
    );
  },
};

export const Table: StoryObj = {
  render: () => {
    const id = 'art_table';
    recordArtifact(THREAD, {
      ...artifactFixture,
      artifactId: id,
      kind: 'table',
      content: '[{"name":"a","score":1}]',
    });
    return (
      <ArtifactCanvasContext.Provider value={{ ...control, selectedId: id }}>
        <ArtifactCanvas
          threadId={THREAD}
          state={{ ...control, selectedId: id }}
        />
      </ArtifactCanvasContext.Provider>
    );
  },
};

export const McpPlaceholder: StoryObj = {
  render: () => {
    const id = 'art_mcp';
    recordArtifact(THREAD, {
      ...artifactFixture,
      artifactId: id,
      kind: 'mcp-app',
      uri: 'ui://tools/dice-roller',
    });
    return (
      <ArtifactCanvasContext.Provider value={{ ...control, selectedId: id }}>
        <ArtifactCanvas
          threadId={THREAD}
          state={{ ...control, selectedId: id }}
        />
      </ArtifactCanvasContext.Provider>
    );
  },
};
