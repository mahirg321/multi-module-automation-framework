import { defineConfig, devices } from '@playwright/test';
import { discoverModules } from './core/config/modules';
import { currentEnv, envFile } from './core/config/env';
import fs from 'node:fs';
import type { FrameworkOptions } from './core/fixtures';

const isCI = !!process.env.CI;
const isLocal = currentEnv() === 'local';
const DEMO_URL = 'http://127.0.0.1:4310/health';

const modules = discoverModules().filter((mod) => !isLocal || fs.existsSync(envFile(mod, 'local')));

export default defineConfig<{}, FrameworkOptions>({
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
    ['allure-playwright', { resultsDir: 'allure-results' }],
  ],
  use: { trace: 'on-first-retry', screenshot: 'only-on-failure' },

  // One project per module and test type, for example portal-api and portal-ui.
  // ENV=local only has the modules that the demo app knows. In every other environment a module
  // without settings fails, so a forgotten secret cannot turn into a green run.
  projects: [
    { name: 'framework', testDir: 'framework-tests' },
    ...modules.flatMap((mod) =>
      mod.types.map((type) => ({
        name: `${mod.name}-${type}`,
        testDir: `modules/${mod.name}/${type}`,
        timeout: mod.timeouts[type] ?? (type === 'performance' ? 120_000 : 30_000),
        // load tests measure time, so they must not compete with each other
        ...(type === 'performance' && { fullyParallel: false, workers: 1 }),
        use: {
          ...(type === 'ui' && { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }),
          moduleName: mod.name,
        },
      })),
    ),
  ],

  // ENV=local tests the demo app in this repo. Any other ENV tests a real environment.
  webServer:
    isLocal
      ? { command: 'npx tsx demo/start.ts', url: DEMO_URL, reuseExistingServer: !isCI }
      : undefined,
});
