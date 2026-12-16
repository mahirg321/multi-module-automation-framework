import { test, expect, CREDENTIALS } from './helpers';
import { redact } from '../core/http/redact';
import { percentile, runLoad } from '../core/utils/load';
import { ApiClient } from '../core/http/api-client';
import { loadSettings } from '../core/config/env';
import { TokenManager } from '../core/auth/token-manager';
import { summarize, toMessage } from '../scripts/summary';

test('secrets are hidden at every level, other values stay', () => {
  expect(redact({ user: 'a', accessToken: 'x', list: [{ Password: 'y', id: 1 }] })).toEqual({
    user: 'a', accessToken: '[hidden]', list: [{ Password: '[hidden]', id: 1 }],
  });
});

test('API calls are in the report without the token', async ({ demo, makeModule, playwright, setEnv }, testInfo) => {
  setEnv({});
  const mod = makeModule('portal', { auth: { strategy: 'password', loginPath: 'auth/login' } }, `BASE_URL=${demo.url}portal/api/\n${CREDENTIALS}`);
  const tokens = new TokenManager(mod, loadSettings(mod, 'test'));
  const context = await playwright.request.newContext({ baseURL: `${demo.url}portal/api/` });
  const client = new ApiClient(context, tokens);
  await client.get('messages');
  const login = await client.post('auth/login', { data: { email: 'qa.user@example.test', password: 'demo-password' } });
  const issued = (await login.json()).accessToken;
  await context.dispose();

  const text = testInfo.attachments.map((a) => `${a.name}\n${a.body}`).join('\n');
  expect(text).toContain('GET /portal/api/messages 200');
  expect(text).toContain('Street light is broken');
  expect(text).not.toContain(await tokens.get());
  expect(issued).toBeTruthy();
  expect(text).not.toContain(issued);
  expect(text).not.toContain('demo-password');
});

test('a path with a leading slash is refused, because it would drop part of BASE_URL', async ({ playwright }) => {
  const context = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:1/api/' });
  await expect(new ApiClient(context).get('/contacts')).rejects.toThrow(/leading slash/);
  await context.dispose();
});

test('load results count failures and never run more at once than asked', async () => {
  let running = 0;
  let most = 0;
  const result = await runLoad({ requests: 20, concurrency: 4 }, async (i) => {
    most = Math.max(most, ++running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running--;
    if (i === 0) throw new Error('network');
    return i !== 1;
  });
  expect(most).toBe(4);
  expect(result).toMatchObject({ requests: 20, failed: 2 });
  expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
  expect(percentile([1, 2, 3, 4], 50)).toBe(2);
});

test('the summary counts nested tests and is only ok when something ran and nothing failed', () => {
  const spec = (title: string, status: string) => ({ title, tests: [{ projectName: 'portal-api', status }] });
  const report = { suites: [{ specs: [spec('a', 'expected')], suites: [{ specs: [spec('b', 'unexpected'), spec('c', 'skipped')] }] }] };
  const summary = summarize(report, 'staging');
  expect(summary).toEqual({
    env: 'staging', ok: false, failures: ['portal-api: b'],
    projects: { 'portal-api': { passed: 1, failed: 1, flaky: 0, skipped: 1 } },
  });
  expect(toMessage(summary)).toContain('❌ Tests failed (staging)');
  expect(summarize({ suites: [] }, 'staging').ok).toBe(false);
});
