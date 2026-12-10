/**
 * Read-only shadow-vs-live routing summary. Derived from the in-process
 * registry (no Postgres, no raw rows), so it works in memory-only mode.
 * Only bounded label values and numeric counts are exposed — no prompts,
 * decision ids, user ids or free-form text (see router/privacy.ts).
 */
import type { Registry } from 'prom-client';
import { routerRegistry } from './router-obs';

export interface RouterSummary {
  /** Decision counts by mode (shadow|live) then source. */
  decisions: Record<string, Record<string, number>>;
  /** Baseline-vs-proposed agreement counts. */
  agreement: { true: number; false: number };
  /** Fallback counts by bounded reason. */
  fallbacks: Record<string, number>;
  /** Router error counts by bounded reason. */
  errors: Record<string, number>;
}

function countBy(
  metrics: Awaited<ReturnType<Registry['getMetricsAsJSON']>>,
  name: string,
  label: string,
): Record<string, number> {
  const result: Record<string, number> = {};
  const metric = metrics.find(m => m.name === name);
  for (const value of metric?.values ?? []) {
    const key = value.labels[label];
    if (typeof key !== 'string' || !key) continue;
    result[key] = (result[key] ?? 0) + value.value;
  }
  return result;
}

/** Snapshot the current router counters. Metric names are unchanged. */
export async function getRouterSummary(
  registry: Registry = routerRegistry,
): Promise<RouterSummary> {
  const metrics = await registry.getMetricsAsJSON();
  const decisions: Record<string, Record<string, number>> = {};
  const metric = metrics.find(m => m.name === 'route_decisions_total');
  for (const value of metric?.values ?? []) {
    const mode = value.labels.mode;
    const source = value.labels.source;
    if (typeof mode !== 'string' || typeof source !== 'string') continue;
    decisions[mode] ??= {};
    decisions[mode][source] = (decisions[mode][source] ?? 0) + value.value;
  }
  const agreement = countBy(
    metrics,
    'route_decision_agreement_total',
    'agreed',
  );
  return {
    decisions,
    agreement: {
      true: agreement.true ?? 0,
      false: agreement.false ?? 0,
    },
    fallbacks: countBy(metrics, 'route_fallback_total', 'reason'),
    errors: countBy(metrics, 'route_errors_total', 'reason'),
  };
}
