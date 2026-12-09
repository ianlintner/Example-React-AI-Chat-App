import { citationFixture } from '@agent-chat/contract/fixtures';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CitationPart } from './citation-part';

const meta: Meta = { title: 'Live parts/Citation' };
export default meta;

export const WithClaim: StoryObj = {
  render: () => (
    <CitationPart
      type='data'
      name='citation'
      id={citationFixture.citationId}
      status={{ type: 'complete' }}
      data={citationFixture}
    />
  ),
};
