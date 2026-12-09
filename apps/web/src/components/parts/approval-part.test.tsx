import {
  approvalRequestFixture,
  invalidPartFixtures,
} from '@agent-chat/contract/fixtures';
import type { ApprovalRequest } from '@agent-chat/contract';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApprovalPart } from './approval-part';

const part = (data: unknown, id = approvalRequestFixture.approvalId) => ({
  type: 'data' as const,
  name: 'approval-request',
  id,
  data,
  status: { type: 'complete' as const },
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mockFetch(status = 200) {
  const fetchMock = vi.fn(
    async (url: string, init?: RequestInit) =>
      new Response(JSON.stringify({ status: 'recorded' }), {
        status,
        headers: { 'content-type': 'application/json' },
      }) as unknown as Response & { url: string; init?: RequestInit },
  );
  // Keep the call arguments inspectable without fabricating a Response type.
  const spy = vi.fn(async (url: string, init?: RequestInit) => {
    await fetchMock(url, init);
    return new Response(JSON.stringify({ status: 'recorded' }), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}

describe('ApprovalPart', () => {
  it('renders the real tool name, risk, summary and the complete payload', () => {
    render(
      <ApprovalPart
        {...part({
          ...approvalRequestFixture,
          approvalId: 'appr_render',
          payload: { path: '/tmp/a', nested: { count: 7 }, flag: true },
        })}
      />,
    );
    const card = screen.getByTestId('approval-part');
    expect(card.getAttribute('data-approval-id')).toBe('appr_render');
    expect(card.getAttribute('data-status')).toBe('pending');
    expect(screen.getByText(/web_fetch/)).toBeTruthy();
    expect(screen.getByText(/external/)).toBeTruthy();
    expect(screen.getByText(approvalRequestFixture.summary)).toBeTruthy();
    expect(screen.getByTestId('approval-payload').textContent).toBe(
      JSON.stringify(
        { path: '/tmp/a', nested: { count: 7 }, flag: true },
        null,
        2,
      ),
    );
  });

  it('POSTs approve and reflects the terminal status in place', async () => {
    const fetchMock = mockFetch();
    render(
      <ApprovalPart
        {...part({ ...approvalRequestFixture, approvalId: 'appr_approve' })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve web_fetch' }));
    await waitFor(() =>
      expect(
        screen.getByTestId('approval-part').getAttribute('data-status'),
      ).toBe('approved'),
    );
    expect(screen.getByText(/Approved — the agent may continue/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain('/runs/run_001/approvals/appr_approve');
    expect(JSON.parse(String(init.body))).toEqual({ decision: 'approve' });
    expect(
      screen.queryByRole('button', { name: 'Approve web_fetch' }),
    ).toBeNull();
  });

  it('POSTs deny and reflects the denied status in place', async () => {
    const fetchMock = mockFetch();
    render(
      <ApprovalPart
        {...part({ ...approvalRequestFixture, approvalId: 'appr_deny' })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Deny web_fetch' }));
    await waitFor(() =>
      expect(
        screen.getByTestId('approval-part').getAttribute('data-status'),
      ).toBe('denied'),
    );
    expect(screen.getByText(/Denied — the agent stopped/)).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toContain('/runs/run_001/approvals/appr_deny');
    expect(JSON.parse(String(init.body))).toEqual({ decision: 'deny' });
  });

  it('renders expired as read-only', () => {
    render(
      <ApprovalPart
        {...part({
          ...approvalRequestFixture,
          approvalId: 'appr_expired',
          status: 'expired',
        })}
      />,
    );
    expect(screen.getByText(/Expired — no decision was made/)).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Approve web_fetch' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Deny web_fetch' })).toBeNull();
  });

  it('is read-only with a clear message when no run id is available', () => {
    const fetchMock = mockFetch();
    render(
      <ApprovalPart
        {...part({
          ...approvalRequestFixture,
          approvalId: 'appr_no_run',
          runId: undefined,
        })}
        activeRunId={null}
      />,
    );
    expect(
      screen.getByText(/No run id is available for this approval/),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Approve web_fetch' }),
    ).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Deny web_fetch' }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the active run id when the part omits it', async () => {
    const fetchMock = mockFetch();
    render(
      <ApprovalPart
        {...part({
          ...approvalRequestFixture,
          approvalId: 'appr_fallback',
          runId: undefined,
        })}
        activeRunId='run_active'
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve web_fetch' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain(
      '/runs/run_active/approvals/appr_fallback',
    );
  });

  it('surfaces request failures accessibly and keeps the card pending', async () => {
    mockFetch(409);
    render(
      <ApprovalPart
        {...part({ ...approvalRequestFixture, approvalId: 'appr_failure' })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Deny web_fetch' }));
    const alert = await screen.findByRole('alert', {}, { timeout: 3000 });
    expect(alert.textContent).toContain('decision failed (409)');
    expect(
      screen.getByTestId('approval-part').getAttribute('data-status'),
    ).toBe('pending');
    expect(
      screen.getByRole('button', { name: 'Deny web_fetch' }),
    ).not.toHaveProperty('disabled', true);
  });

  it('disables both buttons while the decision is in flight', async () => {
    let resolve: (value: Response) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>(r => {
          resolve = r;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <ApprovalPart
        {...part({ ...approvalRequestFixture, approvalId: 'appr_inflight' })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Approve web_fetch' }));
    expect(
      screen.getByRole('button', { name: 'Approve web_fetch' }),
    ).toHaveProperty('disabled', true);
    expect(
      screen.getByRole('button', { name: 'Deny web_fetch' }),
    ).toHaveProperty('disabled', true);
    resolve(new Response('{}', { status: 200 }));
    await waitFor(() =>
      expect(
        screen.getByTestId('approval-part').getAttribute('data-status'),
      ).toBe('approved'),
    );
  });

  it('reflects a terminal stream update by approvalId, ignoring later pending', () => {
    const approved: ApprovalRequest = {
      ...approvalRequestFixture,
      approvalId: 'appr_stream',
      status: 'approved',
    };
    const { rerender } = render(<ApprovalPart {...part(approved)} />);
    expect(
      screen.getByTestId('approval-part').getAttribute('data-status'),
    ).toBe('approved');
    rerender(<ApprovalPart {...part({ ...approved, status: 'pending' })} />);
    expect(
      screen.getByTestId('approval-part').getAttribute('data-status'),
    ).toBe('approved');
  });

  it('propagates a decision to every copy with the same approvalId', async () => {
    mockFetch();
    render(
      <>
        <ApprovalPart
          {...part({
            ...approvalRequestFixture,
            approvalId: 'appr_shared',
          })}
        />
        <ApprovalPart
          {...part({
            ...approvalRequestFixture,
            approvalId: 'appr_shared',
          })}
        />
      </>,
    );
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Approve web_fetch' })[0]!,
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByTestId('approval-part')
          .every(card => card.getAttribute('data-status') === 'approved'),
      ).toBe(true),
    );
  });

  it('drops contract-invalid payloads', () => {
    render(<ApprovalPart {...part(invalidPartFixtures['approval-request'])} />);
    expect(screen.queryByTestId('approval-part')).toBeNull();
  });
});
