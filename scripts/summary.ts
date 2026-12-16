export interface Counts { passed: number; failed: number; flaky: number; skipped: number }
export interface Summary { env: string; ok: boolean; projects: Record<string, Counts>; failures: string[] }

/** Turns Playwright's JSON report into counts per project. */
export function summarize(report: any, env: string): Summary {
  const projects: Record<string, Counts> = {};
  const failures: string[] = [];
  const keys = { expected: 'passed', unexpected: 'failed', flaky: 'flaky', skipped: 'skipped' } as const;

  const visit = (suite: any) => {
    for (const spec of suite.specs ?? []) {
      for (const result of spec.tests) {
        const counts = (projects[result.projectName] ??= { passed: 0, failed: 0, flaky: 0, skipped: 0 });
        counts[keys[result.status as keyof typeof keys]]++;
        if (result.status === 'unexpected') failures.push(`${result.projectName}: ${spec.title}`);
      }
    }
    suite.suites?.forEach(visit);
  };
  report.suites.forEach(visit);

  const ran = Object.keys(projects).length > 0;
  return { env, ok: ran && !failures.length && !report.errors?.length, projects, failures };
}

export function toMessage(summary: Summary, reportUrl?: string): string {
  const lines = Object.entries(summary.projects).map(
    ([name, c]) => `• ${name}: ${c.passed} passed, ${c.failed} failed, ${c.flaky} flaky, ${c.skipped} skipped`,
  );
  const failures = summary.failures.slice(0, 10).map((failure) => `  - ${failure}`);
  return [
    `${summary.ok ? '✅ Tests passed' : '❌ Tests failed'} (${summary.env})`,
    ...lines,
    ...(failures.length ? ['Failed:', ...failures] : []),
    ...(summary.failures.length > 10 ? [`  ...and ${summary.failures.length - 10} more`] : []),
    ...(reportUrl ? [`Report: ${reportUrl}`] : []),
  ].join('\n');
}
