import { stepFixture } from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { StepPart } from './step-part';

const meta: Meta = { title: 'Live parts/Step' };
export default meta;

const render = (data: typeof stepFixture) => (
  <StepPart
    type='data'
    name='step'
    id={data.stepId}
    status={{ type: 'complete' }}
    data={data}
  />
);

export const Running: StoryObj = { render: () => render(stepFixture) };
export const Failed: StoryObj = {
  render: () =>
    render({ ...stepFixture, status: 'failed', error: 'fetch failed' }),
};
