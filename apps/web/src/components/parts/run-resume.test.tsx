import type { GoalRunRecord } from '@/lib/use-run-resume';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RunResume } from './run-resume';

afterEach(cleanup);

const run: GoalRunRecord = {
  runId: 'run_1',
  threadId: 'thr_1',
  status: 'running',
  goal: 'Research the benchmark',
  plan: {
    planId: 'plan_1',
    goal: 'Research the benchmark',
    revision: 0,
    steps: [
      {
        stepId: 'step_1',
        title: 'Read sources',
        successPredicate: 'sources read',
        status: 'succeeded',
      },
    ],
  },
  checkpoints: [
    { stepId: 'step_1', status: 'succeeded', attempt: 1, summary: 'done' },
  ],
  updatedAt: '2026-12-09T00:00:00.000Z',
};

describe('RunResume', () => {
  it('renders checkpointed progress with the contract part renderers', () => {
    render(<RunResume run={run} />);
    expect(screen.getByTestId('run-resume').getAttribute('data-run-id')).toBe(
      'run_1',
    );
    expect(screen.getByTestId('plan-part')).toBeTruthy();
    expect(screen.getByTestId('step-part')).toBeTruthy();
    expect(
      screen.getAllByText('Research the benchmark').length,
    ).toBeGreaterThan(0);
  });

  it('shows a planning placeholder before a plan exists', () => {
    render(<RunResume run={{ ...run, plan: undefined, checkpoints: [] }} />);
    expect(screen.getByText(/Planning/)).toBeTruthy();
    expect(screen.queryByTestId('plan-part')).toBeNull();
  });
});
