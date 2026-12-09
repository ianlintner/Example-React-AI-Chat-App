import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Thread history + resume. The mock model's `/chat` stream finishes almost
 * instantly, so the mid-run state is supplied by intercepting
 * `GET /runs/:runId` with a contract-valid goal-run fixture (see PR body).
 * Thread CRUD itself is exercised against the real agent server.
 */

const runningRun = {
  runId: 'run_resume_fixture',
  threadId: 'thr_history_two',
  ownerId: 'e2e',
  goal: 'Research the benchmark',
  status: 'running',
  plan: {
    planId: 'plan_resume',
    goal: 'Research the benchmark',
    revision: 0,
    steps: [
      {
        stepId: 'step_resume_1',
        title: 'Collect sources',
        successPredicate: 'two sources collected',
        status: 'succeeded',
      },
      {
        stepId: 'step_resume_2',
        title: 'Write summary',
        successPredicate: 'summary written',
        status: 'running',
      },
    ],
  },
  checkpoints: [
    {
      stepId: 'step_resume_1',
      status: 'succeeded',
      attempt: 1,
      summary: 'Found two sources',
      at: '2026-12-09T00:00:00.000Z',
    },
    {
      stepId: 'step_resume_2',
      status: 'running',
      attempt: 1,
      at: '2026-12-09T00:01:00.000Z',
    },
  ],
  stepsExecuted: 1,
  costUnits: 0,
  steerInstructions: [],
  canceled: false,
  sideEffects: [],
  createdAt: '2026-12-09T00:00:00.000Z',
  updatedAt: '2026-12-09T00:01:00.000Z',
};

async function openSidebar(page: Page) {
  const toggle = page.getByRole('button', { name: 'Toggle sidebar' });
  const aside = page.locator('aside');
  // A thread switch remounts the shell with the sidebar collapsed again.
  for (let attempt = 0; attempt < 3 && !(await aside.isVisible()); attempt++) {
    await toggle.click();
    await page.waitForTimeout(100);
  }
  await expect(aside).toBeVisible();
}

test('creates two threads and switches between their histories', async ({
  page,
}) => {
  await page.goto('/');
  await openSidebar(page);

  const newButton = page.locator('aside').getByRole('button', {
    name: 'New',
    exact: true,
  });
  await newButton.click();
  await expect(page.getByTestId('thread-id')).toContainText('thr_', {
    timeout: 10_000,
  });
  const first = (await page.getByTestId('thread-id').textContent())?.replace(
    /^Thread:\s*/,
    '',
  );

  // Selecting a thread remounts the runtime with its history; reopen the
  // shell sidebar before creating the next one.
  await openSidebar(page);
  await newButton.click();
  await expect(page.getByTestId('thread-id')).not.toHaveText(first ?? '', {
    timeout: 10_000,
  });
  const second = (await page.getByTestId('thread-id').textContent())?.replace(
    /^Thread:\s*/,
    '',
  );

  await page.reload();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${second}`, {
    timeout: 10_000,
  });

  await openSidebar(page);
  await page.locator(`aside button[data-thread-id="${first}"]`).click();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${first}`, {
    timeout: 10_000,
  });
  expect(new URL(page.url()).searchParams.get('thread')).toBe(first);

  await openSidebar(page);
  await page.locator(`aside button[data-thread-id="${second}"]`).click();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${second}`, {
    timeout: 10_000,
  });

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('reloads mid-run, re-attaches and renders checkpointed parts', async ({
  page,
}) => {
  await page.route('**/runs/run_resume_fixture', async route => {
    const origin = route.request().headers()['origin'] ?? '*';
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'application/json',
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
      },
      body: JSON.stringify({ run: runningRun }),
    });
  });

  await page.goto('/?run=run_resume_fixture');
  const resume = page.getByTestId('run-resume');
  await expect(resume).toBeVisible({ timeout: 10_000 });
  await expect(resume).toHaveAttribute('data-run-id', 'run_resume_fixture');
  await expect(resume.getByTestId('plan-part')).toBeVisible();
  await expect(resume.getByTestId('step-part').first()).toBeVisible();
  await expect(resume).toContainText('Research the benchmark');

  await page.reload();
  await expect(page.getByTestId('run-resume')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('plan-part')).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
