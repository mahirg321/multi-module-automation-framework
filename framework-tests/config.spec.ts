import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from './helpers';
import { discoverModules, loadModule } from '../core/config/modules';
import { loadSettings } from '../core/config/env';
import { scaffoldModule } from '../scripts/scaffold';

test('finds modules and their test types from folders', async ({ tmp, makeModule }) => {
  makeModule('zeta', {});
  const { dir } = makeModule('alpha', {});
  fs.mkdirSync(path.join(dir, 'api'));
  fs.mkdirSync(path.join(dir, 'performance'));
  fs.mkdirSync(path.join(tmp, 'modules/not-a-module'));

  const found = discoverModules(path.join(tmp, 'modules'));
  expect(found.map((m) => [m.name, m.types])).toEqual([['alpha', ['api', 'performance']], ['zeta', []]]);
});

test('a wrong module.json says what to fix', async ({ makeModule }) => {
  expect(() => makeModule('a', { auth: { strategy: 'magic' } })).toThrow(/"magic" is not one of/);
  expect(() => makeModule('b', { auth: { strategy: 'browser' } })).toThrow(/loginPath is required/);
  expect(() => makeModule('Bad_Name', {})).toThrow(/lower-case/);
});

test('a process variable wins over the env file', async ({ makeModule, setEnv }) => {
  const mod = makeModule('order-service', {}, 'BASE_URL=https://file.test/api\nACCESS_TOKEN=from-file');
  expect(loadSettings(mod, 'test').baseUrl).toBe('https://file.test/api/');
  setEnv({ ORDER_SERVICE_BASE_URL: 'https://ci.test/api/' });
  const settings = loadSettings(mod, 'test');
  expect(settings.baseUrl).toBe('https://ci.test/api/');
  expect(settings.get('ACCESS_TOKEN')).toBe('from-file');
});

test('modules never see each other\'s settings', async ({ makeModule, setEnv }) => {
  setEnv({ BASE_URL: 'https://wrong.test/', ACCESS_TOKEN: 'wrong' });
  const one = loadSettings(makeModule('one', {}, 'BASE_URL=https://one.test/\nACCESS_TOKEN=1'), 'test');
  const two = loadSettings(makeModule('two', {}, 'BASE_URL=https://two.test/'), 'test');
  expect([one.baseUrl, two.baseUrl]).toEqual(['https://one.test/', 'https://two.test/']);
  expect(two.get('ACCESS_TOKEN')).toBeUndefined();
});

test('a missing BASE_URL stops the run', async ({ makeModule }) => {
  expect(() => loadSettings(makeModule('empty', {}), 'test')).toThrow(/BASE_URL is not set for empty\/test.*EMPTY_BASE_URL/s);
});

test('a generated module is valid and never overwrites an existing one', async ({ tmp }) => {
  const dir = scaffoldModule('orders', ['api', 'ui', 'performance'], tmp);
  expect(loadModule(dir)).toMatchObject({ name: 'orders', displayName: 'Orders', types: ['api', 'ui', 'performance'] });
  expect(() => scaffoldModule('orders', ['api'], tmp)).toThrow(/already exists/);
  expect(() => scaffoldModule('Orders!', ['api'], tmp)).toThrow(/lower-case/);
});
