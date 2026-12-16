import { test } from '@playwright/test';

export interface LoadResult {
  requests: number;
  failed: number;
  p50: number;
  p95: number;
  max: number;
}

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) throw new Error('No measurements');
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

/**
 * Runs `action` `requests` times with `concurrency` at once and reports the response times in ms.
 * Good for "is this endpoint still fast enough"; use a load tool such as k6 for thousands of users.
 */
export async function runLoad(
  { requests, concurrency }: { requests: number; concurrency: number },
  action: (index: number) => Promise<boolean>,
): Promise<LoadResult> {
  const times: number[] = [];
  let next = 0;
  let failed = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (next < requests) {
        const index = next++;
        const started = performance.now();
        const ok = await action(index).catch(() => false);
        times.push(performance.now() - started);
        if (!ok) failed++;
      }
    }),
  );

  times.sort((a, b) => a - b);
  const result = {
    requests,
    failed,
    p50: Math.round(percentile(times, 50)),
    p95: Math.round(percentile(times, 95)),
    max: Math.round(times[times.length - 1]),
  };
  await test.info().attach('load result', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  return result;
}
