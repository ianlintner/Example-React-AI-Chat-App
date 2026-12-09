import { planFixture } from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { PlanPart } from './plan-part';

const meta: Meta = { title: 'Live parts/Plan' };
export default meta;

export const ContractPlan: StoryObj = {
  render: () => (
    <PlanPart
      type='data'
      name='plan'
      id={planFixture.planId}
      status={{ type: 'complete' }}
      data={planFixture}
    />
  ),
};
