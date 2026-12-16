import { test, expect, CREDENTIALS, jwt } from './helpers';
import type { DemoServer } from '../demo/server';
import type { ModuleConfig } from '../core/config/modules';
import { loadSettings } from '../core/config/env';
import { TokenManager } from '../core/auth/token-manager';
import { isExpired } from '../core/auth/jwt';
import { ApiClient } from '../core/http/api-client';

const PASSWORD = { auth: { strategy: 'password', loginPath: 'auth/login' } };
const env = (demo: DemoServer, extra = CREDENTIALS) =>
  `BASE_URL=${demo.url}portal/api/\nBASE_UI_URL=${demo.url}portal/\n${extra}`;
const manager = (mod: ModuleConfig) => new TokenManager(mod, loadSettings(mod, 'test'));

test.beforeEach(({ setEnv }) => setEnv({}));

test('a token is expired one minute early; unknown formats are left to the API', () => {
  expect(isExpired(jwt(3600))).toBe(false);
  expect(isExpired(jwt(30))).toBe(true);
  expect(isExpired(jwt(-1), 0)).toBe(true);
  expect(isExpired('opaque-token')).toBe(false);
});

test('signs in once and reuses the token', async ({ demo, makeModule }) => {
  const mod = makeModule('portal', PASSWORD, env(demo));
  const token = await manager(mod).get();
  expect(await manager(mod).get()).toBe(token);
  expect(demo.logins).toBe(1);
});

test('many workers refreshing at the same time sign in once', async ({ demo, makeModule }) => {
  const mod = makeModule('portal', PASSWORD, env(demo));
  const old = await manager(mod).get();
  const fresh = await Promise.all(Array.from({ length: 8 }, () => manager(mod).refresh(old)));
  expect(new Set(fresh).size).toBe(1);
  expect(fresh[0]).not.toBe(old);
  expect(demo.logins).toBe(2);
});

test('a 401 is refreshed and the request is sent again', async ({ demo, makeModule, playwright }) => {
  const mod = makeModule('portal', PASSWORD, env(demo));
  const context = await playwright.request.newContext({ baseURL: loadSettings(mod, 'test').baseUrl });
  const client = new ApiClient(context, manager(mod));
  expect((await client.get('contacts')).status()).toBe(200);

  demo.revokeTokens();
  const response = await client.post('contacts', { data: { name: 'Asha', email: 'asha@example.test' } });
  expect(response.status()).toBe(201);
  expect(demo.logins).toBe(2);
  await context.dispose();
});

test('a wrong password is reported, not hidden', async ({ demo, makeModule }) => {
  const mod = makeModule('portal', PASSWORD, env(demo, 'USER_EMAIL=qa.user@example.test\nUSER_PASSWORD=wrong'));
  await expect(manager(mod).get()).rejects.toThrow(/failed with 401/);
});

test('signs in through a login page with email, password and "Stay signed in?"', async ({ demo, makeModule }) => {
  const mod = makeModule('portal', { auth: { strategy: 'browser', loginPath: '/sso/login' } }, env(demo));
  const token = await manager(mod).get();
  const response = await fetch(`${demo.url}portal/api/contacts`, { headers: { authorization: `Bearer ${token}` } });
  expect(response.status).toBe(200);
});

test('a static token that is missing or expired stops the run', async ({ demo, makeModule }) => {
  await expect(manager(makeModule('a', {}, env(demo, ''))).get()).rejects.toThrow(/ACCESS_TOKEN is not set for a\/test/);
  await expect(manager(makeModule('b', {}, env(demo, `ACCESS_TOKEN=${jwt(-10)}`))).get()).rejects.toThrow(/has expired/);
});
