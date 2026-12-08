import {
  citationFixture,
  invalidPartFixtures,
  planRunStream,
  stepFixture,
} from '@agent-chat/contract/fixtures';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The mock model on `/chat` only emits text and a route decision, so these
 * specs intercept `/chat` and replay contract-valid UI message stream chunks
 * to prove the LIVE thread renders (and safely rejects) the plan, step and
 * citation parts.
 */
const sse = (chunks: readonly unknown[]) =>
  [...chunks.map(c => JSON.stringify(c)), '[DONE]']
    .map(line => `data: ${line}\n\n`)
    .join('');

/** Replay `chunks` for every `/chat` call (plus the CORS preflight). */
async function replayChat(page: Page, chunks: readonly unknown[]) {
  await page.route('**/chat', async route => {
    const origin = route.request().headers()['origin'] ?? '*';
    const cors = {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'content-type',
    };
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: {
        ...cors,
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
      },
      body: sse(chunks),
    });
  });
}

/** Open the live thread and send one message once the composer enables. */
async function sendMessage(page: Page, text: string) {
  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Message' });
  const send = page.getByRole('button', { name: 'Send message' });
  await expect(send).toBeDisabled();
  await input.fill(text);
  for (let attempt = 0; attempt < 10 && (await send.isDisabled()); attempt++) {
    await input.fill('');
    await input.fill(text);
    await page.waitForTimeout(50);
  }
  await expect(send).toBeEnabled();
  await send.click();
}

test('live thread renders plan, step and citation parts', async ({ page }) => {
  await replayChat(page, planRunStream);
  await sendMessage(page, 'Research the benchmark');

  await expect(page.getByTestId('plan-part')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('step-part').first()).toBeVisible();
  await expect(page.getByTestId('citation-part')).toBeVisible();
  await expect(
    page.getByTestId('citation-part').getByRole('link'),
  ).toHaveAttribute('rel', 'noreferrer');

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('live thread drops contract-invalid parts instead of rendering them', async ({
  page,
}) => {
  // Same run shape as `planRunStream`, but with the contract's must-reject
  // plan / step / citation fixtures (javascript: URL, revision 4, attempt 0).
  const invalid = planRunStream.map(chunk => {
    if (chunk.type === 'data-plan') {
      return { ...chunk, data: invalidPartFixtures.plan };
    }
    if (chunk.type === 'data-step') {
      return { ...chunk, data: { ...stepFixture, attempt: 0 } };
    }
    if (chunk.type === 'data-citation') {
      return {
        ...chunk,
        data: { ...citationFixture, url: 'javascript:alert(1)' },
      };
    }
    return chunk;
  });
  await replayChat(page, invalid);
  await sendMessage(page, 'Research the benchmark');

  // The run still completes and streams its text...
  await expect(page.getByText('Reading benchmark sources.')).toBeVisible({
    timeout: 10_000,
  });
  // ...but no invalid part reaches the DOM.
  await expect(page.getByTestId('plan-part')).toHaveCount(0);
  await expect(page.getByTestId('step-part')).toHaveCount(0);
  await expect(page.getByTestId('citation-part')).toHaveCount(0);
  await expect(page.locator('a[href^="javascript:" i]')).toHaveCount(0);
});
