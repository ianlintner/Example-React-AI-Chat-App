import { approvalRequestFixture } from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApprovalPart } from './approval-part';

const meta: Meta = { title: 'Live parts/Approval request' };
export default meta;

const render = (data: typeof approvalRequestFixture) => (
  <ApprovalPart
    type='data'
    name='approval-request'
    id={data.approvalId}
    status={{ type: 'complete' }}
    data={data}
    activeRunId={data.runId ?? null}
  />
);

export const Pending: StoryObj = {
  render: () => render(approvalRequestFixture),
};
export const Approved: StoryObj = {
  render: () => render({ ...approvalRequestFixture, status: 'approved' }),
};
export const Denied: StoryObj = {
  render: () => render({ ...approvalRequestFixture, status: 'denied' }),
};
export const Expired: StoryObj = {
  render: () => render({ ...approvalRequestFixture, status: 'expired' }),
};
export const MissingRunId: StoryObj = {
  render: () =>
    render({
      ...approvalRequestFixture,
      approvalId: 'appr_story_no_run',
      runId: undefined,
    }),
};
