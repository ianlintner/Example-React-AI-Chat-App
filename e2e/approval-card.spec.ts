import { approvalRequestFixture } from '@agent-chat/contract/fixtures';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The mock model on /chat does not reach an approval gate, so this spec
 * patches the browser's fetch with a contract-valid UI-message stream: the
 * first frames pause at `data-approval-request` (pending); the approval POST
 * then streams the status update and either the continuation or the stop.
 * This is route interception with a contract-valid fixture, not a live gate.
 */

interface MockState {
  controller?: ReadableStreamDefaultController<Uint8Array>;
  decisions: { approvalId: string; decision: string }[];
}

declare global {
  interface Window {
    __approvalMock: MockState;
  }
}

const fixture = approvalRequestFixture;

async function installMock(page: Page) {
  await page.addInitScript(
    ({ approval }) => {
      const state = { decisions: [] } as Window['__approvalMock'];
      window.__approvalMock = state;
      const encoder = new TextEncoder();
      const frame = (chunk: unknown) => `data: ${JSON.stringify(chunk)}\n\n`;
      const original = window.fetch.bind(window);
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/chat') && init?.method === 'POST') {
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              state.controller = controller;
              controller.enqueue(
                encoder.encode(
                  frame({ type: 'start-step' }) +
                    frame({ type: 'text-start', id: 'txt_gate' }) +
                    frame({
                      type: 'text-delta',
                      id: 'txt_gate',
                      delta: 'Paused at the approval gate.',
                    }) +
                    frame({ type: 'text-end', id: 'txt_gate' }) +
                    frame({
                      type: 'data-approval-request',
                      id: approval.approvalId,
                      data: approval,
                    }),
                ),
              );
            },
          });
          return new Response(stream, {
            status: 200,
            headers: {
              'content-type': 'text/event-stream',
              'x-vercel-ai-ui-message-stream': 'v1',
              'x-run-id': approval.runId ?? 'run_001',
            },
          });
        }
        const match = url.match(/\/runs\/([^/]+)\/approvals\/([^/]+)$/);
        if (match && init?.method === 'POST') {
          const body = JSON.parse(String(init.body ?? '{}')) as {
            decision: string;
          };
          state.decisions.push({
            approvalId: decodeURIComponent(match[2] ?? ''),
            decision: body.decision,
          });
          const approved = body.decision === 'approve';
          const rest =
            frame({
              type: 'data-approval-request',
              id: approval.approvalId,
              data: {
                ...approval,
                status: approved ? 'approved' : 'denied',
              },
            }) +
            frame({
              type: 'data-step',
              id: 'step_gate',
              data: {
                stepId: 'step_gate',
                status: approved ? 'succeeded' : 'failed',
                attempt: 1,
                summary: approved ? 'Tool executed.' : 'Tool was denied.',
              },
            }) +
            frame({ type: 'text-start', id: 'txt_result' }) +
            frame({
              type: 'text-delta',
              id: 'txt_result',
              delta: approved
                ? 'Run continued after approval.'
                : 'Run stopped after denial.',
            }) +
            frame({ type: 'text-end', id: 'txt_result' }) +
            frame({ type: 'finish-step' }) +
            frame({ type: 'finish', finishReason: 'stop' });
          state.controller?.enqueue(encoder.encode(rest));
          state.controller?.close();
          return new Response(JSON.stringify({ status: 'recorded' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return original(input, init);
      };
    },
    { approval: fixture },
  );
}

async function openAtGate(page: Page) {
  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Message' });
  const send = page.getByRole('button', { name: 'Send message' });
  await expect(send).toBeDisabled();
  await input.fill('Run the goal with an approval gate');
  for (let attempt = 0; attempt < 10 && (await send.isDisabled()); attempt++) {
    await input.fill('');
    await input.fill('Run the goal with an approval gate');
    await page.waitForTimeout(50);
  }
  await expect(send).toBeEnabled();
  await send.click();
  const card = page.getByTestId('approval-part');
  await expect(card).toBeVisible({ timeout: 10_000 });
  return card;
}

test('approval path: card shows the payload, POSTs approve and the run continues', async ({
  page,
}) => {
  await installMock(page);
  const card = await openAtGate(page);
  await expect(card).toHaveAttribute('data-status', 'pending');
  await expect(card.getByTestId('approval-payload')).toContainText(
    'pgvector/benchmarks',
  );
  await expect(card).toContainText(fixture.summary);
  await expect(card.getByText('external', { exact: false })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);

  await card.getByRole('button', { name: 'Approve web_fetch' }).click();
  await expect(card).toHaveAttribute('data-status', 'approved');
  await expect(page.getByText('Run continued after approval.')).toBeVisible({
    timeout: 10_000,
  });
  expect(await page.evaluate(() => window.__approvalMock.decisions)).toEqual([
    { approvalId: fixture.approvalId, decision: 'approve' },
  ]);
});

test('deny path: POSTs deny and the run stops', async ({ page }) => {
  await installMock(page);
  const card = await openAtGate(page);
  await card.getByRole('button', { name: 'Deny web_fetch' }).click();
  await expect(card).toHaveAttribute('data-status', 'denied');
  await expect(page.getByText('Run stopped after denial.')).toBeVisible({
    timeout: 10_000,
  });
  expect(await page.evaluate(() => window.__approvalMock.decisions)).toEqual([
    { approvalId: fixture.approvalId, decision: 'deny' },
  ]);
});
