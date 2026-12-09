import type { GoalRunRecord } from '@/lib/use-run-resume';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { RunResume } from './run-resume';

const run: GoalRunRecord = {
  runId: 'run_story',
  threadId: 'thr_story',
  status: 'running',
  goal: 'Compare benchmark results across sources.',
  plan: {
    planId: 'plan_story',
    goal: 'Compare benchmark results across sources.',
    revision: 0,
    steps: [
      {
        stepId: 'step_story_1',
        title: 'Collect sources',
        successPredicate: 'at least two sources',
        status: 'succeeded',
      },
      {
        stepId: 'step_story_2',
        title: 'Summarize findings',
        successPredicate: 'summary written',
        status: 'running',
      },
    ],
  },
  checkpoints: [
    {
      stepId: 'step_story_1',
      status: 'succeeded',
      attempt: 1,
      summary: 'Found three sources',
    },
    { stepId: 'step_story_2', status: 'running', attempt: 1 },
  ],
  updatedAt: '2026-12-09T00:00:00.000Z',
};

const meta = {
  title: 'Parts/RunResume',
  component: RunResume,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof RunResume>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InFlight: Story = { args: { run } };
