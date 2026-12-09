import {
  invalidPartFixtures,
  stepFixture,
} from '@agent-chat/contract/fixtures';
import type { Step } from '@agent-chat/contract';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StepPart } from './step-part';

const part = <T,>(data: T, name: string, id?: string) => ({
  type: 'data' as const,
  name,
  id,
  data,
  status: { type: 'complete' as const },
});

afterEach(cleanup);

describe('StepPart', () => {
  it('renders a compact status row for a standalone step', () => {
    render(
      <StepPart {...part<Step>(stepFixture, 'step', stepFixture.stepId)} />,
    );
    const row = screen.getByTestId('step-part');
    expect(row.getAttribute('data-step-id')).toBe(stepFixture.stepId);
    expect(row.getAttribute('data-status')).toBe('running');
    expect(row.textContent).toContain('running');
    expect(row.textContent).toContain('attempt 1');
  });

  it('shows an error summary when the step failed', () => {
    render(
      <StepPart
        {...part<Step>(
          { ...stepFixture, status: 'failed', error: 'fetch failed' },
          'step',
          stepFixture.stepId,
        )}
      />,
    );
    expect(screen.getByTestId('step-part').getAttribute('data-status')).toBe(
      'failed',
    );
    expect(screen.getByText('fetch failed')).toBeTruthy();
  });

  it('renders nothing for the contract-invalid step fixture', () => {
    render(
      <StepPart {...part(invalidPartFixtures.step, 'step', 'step_bad')} />,
    );
    expect(screen.queryByTestId('step-part')).toBeNull();
  });

  it('renders nothing for an unknown status', () => {
    render(
      <StepPart
        {...part({ ...stepFixture, status: 'exploded' }, 'step', 'step_bad')}
      />,
    );
    expect(screen.queryByTestId('step-part')).toBeNull();
  });
});
