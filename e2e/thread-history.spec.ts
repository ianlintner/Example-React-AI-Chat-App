import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Thread history + resume against the real agent server (LLM_PROVIDER=mock).
 * POST /chat returns `x-run-id` for a chat run in ThreadStore; the client
 * resumes via GET /chat/:runId/stream, not GET /runs/:runId (goal runs).
 */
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

async function newThread(page: Page, previous?: string): Promise<string> {
  await openSidebar(page);
  // The client starts on a locally generated draft id. "New" creates the
  // thread on the server asynchronously, so wait for the selected id to
  // change before reading it — otherwise the draft id (which never appears
  // in the thread list) is captured and later sidebar lookups fail.
  const threadId = page.getByTestId('thread-id');
  const before = await threadId.textContent();
  await page
    .locator('aside')
    .getByRole('button', { name: 'New', exact: true })
    .click();
  await expect(threadId).not.toHaveText(before ?? '', { timeout: 10_000 });
  await expect(threadId).toContainText('thr_', {
    timeout: 10_000,
  });
  const label = await threadId.textContent();
  const id = label?.replace(/^Thread:\s*/, '') ?? '';
  expect(id).not.toBe(before?.replace(/^Thread:\s*/, ''));
  if (previous) expect(id).not.toBe(previous);
  // The server-created thread must be in the list before callers try to
  // select it again (the sidebar itself may be collapsed at this point).
  await expect(
    page.locator(`aside button[data-thread-id="${id}"]`),
  ).toHaveCount(1, {
    timeout: 10_000,
  });
  return id;
}

async function send(page: Page, text: string) {
  const input = page.getByRole('textbox', { name: 'Message' });
  const button = page.getByRole('button', { name: 'Send message' });
  await input.fill(text);
  for (
    let attempt = 0;
    attempt < 10 && (await button.isDisabled());
    attempt++
  ) {
    await input.fill('');
    await input.fill(text);
    await page.waitForTimeout(50);
  }
  await expect(button).toBeEnabled();
  await button.click();
}

test('creates two threads, switches between their histories and keeps saved messages', async ({
  page,
}) => {
  await page.goto('/');
  const first = await newThread(page);
  await send(page, 'First thread question');
  await expect(page.getByText('First thread question')).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText('Mock reply from the agent.')).toBeVisible({
    timeout: 10_000,
  });

  const second = await newThread(page, first);
  // Switching back must load the first thread's persisted turns into the
  // runtime at creation time, not leave an empty thread.
  await openSidebar(page);
  const firstButton = page.locator(`aside button[data-thread-id="${first}"]`);
  await expect(firstButton).toBeVisible({ timeout: 10_000 });
  await firstButton.click();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${first}`, {
    timeout: 10_000,
  });
  await expect(page.getByText('First thread question')).toBeVisible({
    timeout: 10_000,
  });

  await openSidebar(page);
  await page.locator(`aside button[data-thread-id="${second}"]`).click();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${second}`, {
    timeout: 10_000,
  });
  await expect(page.getByText('First thread question')).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${second}`, {
    timeout: 10_000,
  });

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('reloads with a real chat run id and replays it from the server', async ({
  page,
}) => {
  await page.goto('/');
  const threadId = await newThread(page);

  const chatResponse = page.waitForResponse(
    response =>
      response.url().endsWith('/chat') &&
      response.request().method() === 'POST',
  );
  await send(page, 'Resume this run');
  const posted = await chatResponse;
  const runId = posted.headers()['x-run-id'];
  expect(runId).toMatch(/^run_/);
  await expect(page.getByText('Mock reply from the agent.')).toBeVisible({
    timeout: 10_000,
  });

  // No route interception: the browser really calls GET /chat/:runId/stream.
  await page.goto(`/?thread=${threadId}&run=${runId}&resumeThread=${threadId}`);
  const resume = page.getByTestId('run-resume');
  await expect(resume).toBeVisible({ timeout: 10_000 });
  await expect(resume).toHaveAttribute('data-run-id', runId ?? '');
  await expect(resume.getByTestId('run-resume-text')).toContainText(
    'Mock reply from the agent.',
  );
  // The stream ends on the server, so the header leaves "Resuming" state.
  await expect(resume).toHaveAttribute('data-resume-status', 'completed', {
    timeout: 10_000,
  });
  expect(new URL(page.url()).searchParams.has('run')).toBe(false);

  await page.reload();
  await expect(page.getByTestId('run-resume')).toHaveCount(0);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('a resumed run is cleared when switching threads', async ({ page }) => {
  await page.goto('/');
  const first = await newThread(page);
  const chatResponse = page.waitForResponse(
    response =>
      response.url().endsWith('/chat') &&
      response.request().method() === 'POST',
  );
  await send(page, 'Keep this run scoped');
  const runId = (await chatResponse).headers()['x-run-id'];
  expect(runId).toMatch(/^run_/);
  const second = await newThread(page, first);

  await page.goto(`/?thread=${first}&run=${runId}&resumeThread=${first}`);
  await expect(page.getByTestId('run-resume')).toBeVisible({ timeout: 10_000 });
  await openSidebar(page);
  await page.locator(`aside button[data-thread-id="${second}"]`).click();
  await expect(page.getByTestId('thread-id')).toHaveText(`Thread: ${second}`, {
    timeout: 10_000,
  });
  await expect(page.getByTestId('run-resume')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.has('run')).toBe(false);
});
