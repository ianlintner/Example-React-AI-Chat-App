import {
  artifactFixture,
  invalidPartFixtures,
} from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ArtifactCanvasContext,
  type ArtifactCanvasState,
} from '@/components/shell/artifact-canvas';
import { ArtifactPart } from './artifact-part';

const meta: Meta = {
  title: 'Live parts/Artifact',
};
export default meta;

const control: ArtifactCanvasState = {
  threadId: 'thr_story',
  selectedId: null,
  version: null,
  open: () => {},
  close: () => {},
  selectVersion: () => {},
};

const render = (data: unknown) => (
  <ArtifactCanvasContext.Provider value={control}>
    <ArtifactPart
      type='data'
      name='artifact'
      id={artifactFixture.artifactId}
      status={{ type: 'complete' }}
      data={data}
    />
  </ArtifactCanvasContext.Provider>
);

export const Chip: StoryObj = { render: () => render(artifactFixture) };
export const Invalid: StoryObj = {
  render: () => render(invalidPartFixtures.artifact),
};
