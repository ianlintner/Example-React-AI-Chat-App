import type { StepStatus } from '@agent-chat/contract';

/**
 * Display label for a contract step status. Shared by the plan preview and
 * the data-part renderers so the live thread and fixtures never drift apart.
 */
export const statusLabel: Record<StepStatus, string> = {
  pending: 'pending',
  running: 'running',
  succeeded: 'done',
  failed: 'failed',
  skipped: 'skipped',
  'awaiting-approval': 'needs approval',
};
