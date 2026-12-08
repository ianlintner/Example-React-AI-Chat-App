import { planFixture } from '@agent-chat/contract/fixtures';
import type { Plan } from '@agent-chat/contract';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PlanPart } from './plan-part';

const part = <T,>(data: T, name: string, id?: string) => ({
  type: 'data' as const,
  name,
  id,
  data,
  status: { type: 'complete' as const },
});

afterEach(cleanup);

describe('PlanPart', () => {
  it('renders the plan goal, revision and step statuses', () => {
    render(
      <PlanPart {...part<Plan>(planFixture, 'plan', planFixture.planId)} />,
    );
    expect(screen.getByTestId('plan-part').textContent).toContain(
      planFixture.goal,
    );
    expect(screen.getByTestId('plan-part').getAttribute('data-plan-id')).toBe(
      planFixture.planId,
    );
    for (const step of planFixture.steps) {
      expect(screen.getByText(step.title)).toBeTruthy();
    }
    expect(screen.getByText(/Revision 0 · 3 steps/)).toBeTruthy();
  });
});
