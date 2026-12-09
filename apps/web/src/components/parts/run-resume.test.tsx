import type { ChatRunSnapshot } from '@/lib/use-run-resume';
import { cleanup, render, screen } from '@testing-library/react';
import { planFixture, stepFixture } from '@agent-chat/contract/fixtures';
import { afterEach, describe, expect, it } from 'vitest';
import { RunResume } from './run-resume';

afterEach(cleanup);

const snapshot: ChatRunSnapshot = {
  runId: 'run_1',
  parts: [
    { id: planFixture.planId, name: 'plan', data: planFixture },
    { id: stepFixture.stepId, name: 'step', data: stepFixture },
  ],
  text: 'Reading benchmark sources.',
  status: 'running',
};

describe('RunResume', () => {
  it('renders replayed parts with the contract part renderers', () => {
    render(<RunResume snapshot={snapshot} live />);
    const panel = screen.getByTestId('run-resume');
    expect(panel.getAttribute('data-run-id')).toBe('run_1');
    expect(panel.getAttribute('data-resume-status')).toBe('running');
    expect(screen.getByTestId('plan-part')).toBeTruthy();
    expect(screen.getByTestId('step-part')).toBeTruthy();
    expect(screen.getByTestId('run-resume-text').textContent).toBe(
      'Reading benchmark sources.',
    );
  });

  it('shows the terminal status when the replay stream ends', () => {
    render(
      <RunResume
        snapshot={{ ...snapshot, status: 'completed' }}
        live={false}
      />,
    );
    expect(
      screen.getByTestId('run-resume').getAttribute('data-resume-status'),
    ).toBe('completed');
    expect(screen.getByText(/Resumed run run_1/)).toBeTruthy();
  });

  it('shows a replay placeholder before any chunk arrives', () => {
    render(
      <RunResume
        snapshot={{ runId: 'run_1', parts: [], text: '', status: 'running' }}
        live
      />,
    );
    expect(screen.getByText(/Replaying run/)).toBeTruthy();
    expect(screen.queryByTestId('plan-part')).toBeNull();
  });
});
