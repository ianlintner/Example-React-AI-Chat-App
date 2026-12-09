import type { ChatRunSnapshot } from '@/lib/use-run-resume';
import {
  citationFixture,
  planFixture,
  stepFixture,
} from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { RunResume } from './run-resume';

const snapshot: ChatRunSnapshot = {
  runId: 'run_story',
  parts: [
    { id: planFixture.planId, name: 'plan', data: planFixture },
    { id: stepFixture.stepId, name: 'step', data: stepFixture },
    { id: citationFixture.citationId, name: 'citation', data: citationFixture },
  ],
  text: 'Reading benchmark sources.',
  status: 'running',
};

const meta = {
  title: 'Parts/RunResume',
  component: RunResume,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof RunResume>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Resuming: Story = { args: { snapshot, live: true } };
export const Finished: Story = {
  args: { snapshot: { ...snapshot, status: 'completed' }, live: false },
};
