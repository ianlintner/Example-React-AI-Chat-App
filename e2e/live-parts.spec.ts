import { planRunStream } from '@agent-chat/contract/fixtures';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * The mock model on `/chat` only emits text and a route decision, so this
 * spec intercepts `/chat` and replays the contract's canonical `planRunStream`
 * (contract-valid UI message stream chunks) to prove the LIVE thread renders
 * the plan, step and citation parts.
 */
const sse = [...planRunStream.map(c => JSON.stringify(c)), '[DONE]']
  .map(line => `data: ${line}\n\n`)
  .join('');

test('live thread renders plan, step and citation parts', async ({ page }) => {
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
      body: sse,
    });
  });

  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Message' });
  const send = page.getByRole('button', { name: 'Send message' });
  await expect(send).toBeDisabled();
  await input.fill('Research the benchmark');
  for (let attempt = 0; attempt < 10 && (await send.isDisabled()); attempt++) {
    await input.fill('');
    await input.fill('Research the benchmark');
    await page.waitForTimeout(50);
  }
  await expect(send).toBeEnabled();
  await send.click();

  await expect(page.getByTestId('plan-part')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('step-part').first()).toBeVisible();
  await expect(page.getByTestId('citation-part')).toBeVisible();
  await expect(
    page.getByTestId('citation-part').getByRole('link'),
  ).toHaveAttribute('rel', 'noreferrer');

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
