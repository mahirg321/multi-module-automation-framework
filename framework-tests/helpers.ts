import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test as base } from '@playwright/test';
import { startDemoServer, type DemoServer } from '../demo/server';
import { loadModule, type ModuleConfig } from '../core/config/modules';

interface Fixtures {
  tmp: string;
  demo: DemoServer;
  /** Sets process variables and puts the old values back afterwards. */
  setEnv(values: Record<string, string>): void;
  makeModule(name: string, config: object, env?: string): ModuleConfig;
}

/** Each test gets its own demo server, token cache and modules folder. */
export const test = base.extend<Fixtures>({
  tmp: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'framework-'));
    await use(dir);
    fs.rmSync(dir, { recursive: true, force: true });
  },
  setEnv: async ({ tmp }, use) => {
    const before = { ...process.env };
    process.env.AUTH_CACHE_DIR = path.join(tmp, 'auth');
    await use((values) => Object.assign(process.env, values));
    for (const key of Object.keys(process.env)) if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  },
  demo: async ({}, use) => {
    const demo = await startDemoServer();
    await use(demo);
    await demo.close();
  },
  makeModule: async ({ tmp }, use) => {
    await use((name, config, env = '') => {
      const dir = path.join(tmp, 'modules', name);
      fs.mkdirSync(path.join(dir, 'envs'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'module.json'), JSON.stringify(config));
      fs.writeFileSync(path.join(dir, 'envs/.env.test'), env);
      return loadModule(dir);
    });
  },
});

export const CREDENTIALS = 'USER_EMAIL=qa.user@example.test\nUSER_PASSWORD=demo-password\n';

export const jwt = (expiresInSeconds: number) =>
  ['{}', JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expiresInSeconds }), 'x']
    .map((part) => Buffer.from(part).toString('base64url'))
    .join('.');

export { expect } from '@playwright/test';
