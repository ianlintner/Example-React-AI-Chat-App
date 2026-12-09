import { artifactFixture, planRunStream } from '@agent-chat/contract/fixtures';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The mock model does not emit artifacts, so this spec patches the browser's
 * fetch with contract-valid `data-artifact` chunks (v1 then v2 with the same
 * chunk id) into the live thread. v2 is paced after v1 because assistant-ui
 * reconciles same-id parts in place.
 */
async function replayArtifacts(page: Page) {
  const withoutArtifact = planRunStream.filter(
    chunk => chunk.type !== 'data-artifact',
  );
  const v1 = { ...artifactFixture, version: 1 };
  const v2 = {
    ...artifactFixture,
    version: 2,
    content: '# Recommendation v2\n\nUse **pgvector** for production.\n',
  };
  const chunks = [
    ...withoutArtifact,
    { type: 'data-artifact', id: v1.artifactId, data: v1 },
    { type: 'data-artifact', id: v2.artifactId, data: v2 },
    { type: 'finish', finishReason: 'stop' },
  ];
  await page.addInitScript(
    ({ all, first, second }) => {
      const original = window.fetch.bind(window);
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (!url.includes('/chat') || init?.method !== 'POST') {
          return original(input, init);
        }
        const encoder = new TextEncoder();
        const frame = (chunk: unknown) => `data: ${JSON.stringify(chunk)}\n\n`;
        return new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              for (const chunk of all) {
                controller.enqueue(encoder.encode(frame(chunk)));
                if (chunk === first) {
                  setTimeout(() => {
                    controller.enqueue(encoder.encode(frame(second)));
                    controller.enqueue(
                      encoder.encode(
                        `data: ${JSON.stringify(all[all.length - 1])}\n\n`,
                      ),
                    );
                    controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                    controller.close();
                  }, 700);
                  return;
                }
              }
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
            },
          }),
          {
            status: 200,
            headers: {
              'content-type': 'text/event-stream',
              'x-vercel-ai-ui-message-stream': 'v1',
            },
          },
        );
      };
    },
    {
      all: chunks,
      first: chunks[withoutArtifact.length],
      second: chunks[withoutArtifact.length + 1],
    },
  );
}

async function replayHistory(page: Page) {
  const message = {
    id: 'msg_saved_artifact',
    role: 'assistant',
    parts: [
      {
        type: 'data-artifact',
        id: artifactFixture.artifactId,
        data: artifactFixture,
      },
      {
        type: 'data-artifact',
        id: artifactFixture.artifactId,
        data: {
          ...artifactFixture,
          version: 2,
          content: '# Recommendation v2\n\nUse **pgvector**.\n',
        },
      },
    ],
  };
  await page.addInitScript(
    ({ savedId, savedMessage }) => {
      const original = window.fetch.bind(window);
      window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes(`/threads/${savedId}`) && !init?.method) {
          return new Response(
            JSON.stringify({
              threadId: savedId,
              title: 'Saved artifact',
              createdAt: '',
              updatedAt: '',
              messages: [savedMessage],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        return original(input, init);
      };
    },
    { savedId: 'thr_artifact_history', savedMessage: message },
  );
}

async function sendMessage(page: Page) {
  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Message' });
  const send = page.getByRole('button', { name: 'Send message' });
  await expect(send).toBeDisabled();
  await input.fill('Recommend a vector database');
  for (let attempt = 0; attempt < 10 && (await send.isDisabled()); attempt++) {
    await input.fill('');
    await input.fill('Recommend a vector database');
    await page.waitForTimeout(50);
  }
  await expect(send).toBeEnabled();
  await send.click();
}

test.describe('artifacts canvas (desktop)', () => {
  test('opens a v2 artifact, keeps v1 selectable and is axe-clean', async ({
    page,
  }) => {
    await replayArtifacts(page);
    await sendMessage(page);
    const chip = page.getByTestId('artifact-part');
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await expect(chip).toHaveAttribute(
      'data-artifact-id',
      artifactFixture.artifactId,
    );
    await chip.click();

    const canvas = page.getByTestId('artifact-canvas');
    await expect(canvas).toBeVisible();
    await expect(canvas.getByTestId('artifact-version')).toContainText('v2');
    await expect(canvas.getByText('Recommendation v2')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'v1' })).toBeVisible();
    await canvas.getByRole('button', { name: 'v1' }).click();
    await expect(canvas.getByTestId('artifact-version')).toContainText('v1');
    await expect(canvas.getByText('Recommendation v2')).toHaveCount(0);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('artifacts canvas (tablet)', () => {
  // MobileSheet is hidden from md (768px) up, so 900px must use the panel.
  test.use({ viewport: { width: 900, height: 900 } });

  test('opens the panel at tablet width instead of a hidden sheet', async ({
    page,
  }) => {
    await replayArtifacts(page);
    await sendMessage(page);
    const chip = page.getByTestId('artifact-part');
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await chip.click();

    const canvas = page.getByTestId('artifact-canvas');
    await expect(canvas).toBeVisible();
    await expect(canvas.getByTestId('artifact-version')).toContainText('v2');
    await expect(page.getByRole('dialog', { name: 'Artifacts' })).toHaveCount(
      0,
    );

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('artifacts canvas (mobile sheet)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens in the sheet, closes on Escape and is axe-clean', async ({
    page,
  }) => {
    await replayArtifacts(page);
    await sendMessage(page);
    const chip = page.getByTestId('artifact-part');
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await chip.click();

    const sheet = page.getByRole('dialog', { name: 'Artifacts' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('artifact-version')).toContainText('v2');
    await expect(page.getByTestId('artifact-canvas')).toHaveCount(0);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(chip).toBeFocused();
  });
});

test.describe('artifacts canvas (saved history)', () => {
  test('replayed chips keep their artifacts when the shell mounts', async ({
    page,
  }) => {
    await replayHistory(page);
    await page.goto('/?thread=thr_artifact_history');
    const chip = page.getByRole('button', {
      name: 'Open Local vector database recommendation v1',
    });
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await chip.click();

    const canvas = page.getByTestId('artifact-canvas');
    await expect(canvas).toBeVisible();
    // Both replayed versions survived the shell's mount effect.
    await expect(canvas.getByTestId('artifact-version')).toContainText('v1');
    await expect(canvas.getByRole('button', { name: 'v2' })).toBeVisible();
    await canvas.getByRole('button', { name: 'v2' }).click();
    await expect(canvas.getByTestId('artifact-version')).toContainText('v2');
    await expect(canvas.getByText('Recommendation v2')).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});
