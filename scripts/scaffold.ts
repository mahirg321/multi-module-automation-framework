import fs from 'node:fs';
import path from 'node:path';
import { MODULES_DIR, TEST_TYPES, type TestType } from '../core/config/modules';

const API_SPEC = `import { test, expect } from '../../../../core/fixtures';
import { expectJson } from '../../../../core/utils/checks';

test('health', { tag: ['@smoke', '@p0'] }, async ({ anonymousClient }) => {
  expect(await expectJson(await anonymousClient.get('health'))).toHaveProperty('status');
});
`;
const UI_SPEC = `import { test, expect } from '../../../../core/fixtures';

test('the start page opens', { tag: ['@smoke', '@p0'] }, async ({ page }) => {
  const response = await page.goto('');
  expect(response?.ok()).toBe(true);
});
`;
const PERFORMANCE_SPEC = `import { test, expect } from '../../../core/fixtures';
import { runLoad } from '../../../core/utils/load';

test('health stays fast', { tag: '@performance' }, async ({ anonymousClient }) => {
  const result = await runLoad({ requests: 50, concurrency: 5 }, async () => (await anonymousClient.get('health')).ok());
  expect(result.failed).toBe(0);
  expect(result.p95).toBeLessThan(1000);
});
`;
const FILES: Record<TestType, [string, string]> = {
  api: ['api/specs/health.spec.ts', API_SPEC],
  ui: ['ui/specs/start.spec.ts', UI_SPEC],
  performance: ['performance/health.spec.ts', PERFORMANCE_SPEC],
};

/** Creates a module that runs straight away once its env file is filled in. Returns its folder. */
export function scaffoldModule(name: string, types: TestType[] = ['api'], modulesDir = MODULES_DIR): string {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error('Use lower-case letters, numbers and dashes, for example "order-service"');
  const wrong = types.find((type) => !TEST_TYPES.includes(type));
  if (wrong) throw new Error(`Unknown type "${wrong}". Use ${TEST_TYPES.join(', ')}`);
  const dir = path.join(modulesDir, name);
  if (fs.existsSync(dir)) throw new Error(`${dir} already exists`);

  const write = (file: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  };
  const displayName = name[0].toUpperCase() + name.slice(1).replace(/-/g, ' ');
  write('module.json', `${JSON.stringify({ displayName, auth: { strategy: 'static' } }, null, 2)}\n`);
  write(
    'envs/.env.example',
    [
      '# Copy to .env.<environment>, for example .env.staging, then run with ENV=staging. Never commit the copy.',
      `BASE_URL=https://api.example.com/${name}/`,
      ...(types.includes('ui') ? ['BASE_UI_URL=https://app.example.com/'] : []),
      'ACCESS_TOKEN=',
      '',
    ].join('\n'),
  );
  for (const type of types) write(...FILES[type]);
  return dir;
}
