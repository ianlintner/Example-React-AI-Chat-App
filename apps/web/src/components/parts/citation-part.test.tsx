import { citationFixture } from '@agent-chat/contract/fixtures';
import type { Citation } from '@agent-chat/contract';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CitationPart } from './citation-part';

const part = <T,>(data: T, name: string, id?: string) => ({
  type: 'data' as const,
  name,
  id,
  data,
  status: { type: 'complete' as const },
});

afterEach(cleanup);

describe('CitationPart', () => {
  it('renders the source title, claim and a safe external link', () => {
    render(
      <CitationPart
        {...part<Citation>(
          citationFixture,
          'citation',
          citationFixture.citationId,
        )}
      />,
    );
    const root = screen.getByTestId('citation-part');
    expect(root.getAttribute('data-citation-id')).toBe(
      citationFixture.citationId,
    );
    expect(screen.getByText(citationFixture.title)).toBeTruthy();
    expect(screen.getByText(citationFixture.claim ?? '')).toBeTruthy();
    const link = screen.getByRole('link', { name: citationFixture.title });
    expect(link.getAttribute('href')).toBe(citationFixture.url);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
  });

  it('shows the excerpt when no claim is present', () => {
    const { claim: _claim, ...withoutClaim } = citationFixture;
    render(
      <CitationPart
        {...part<Citation>(
          withoutClaim,
          'citation',
          citationFixture.citationId,
        )}
      />,
    );
    expect(screen.getByText(citationFixture.excerpt)).toBeTruthy();
  });
});
