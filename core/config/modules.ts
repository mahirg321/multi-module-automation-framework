import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const MODULES_DIR = path.join(ROOT, 'modules');

export const TEST_TYPES = ['api', 'ui', 'performance'] as const;
export type TestType = (typeof TEST_TYPES)[number];

/** A value sent to the browser: either fixed text or the name of an env key. */
export interface BrowserValue {
  name: string;
  value?: string;
  fromEnv?: string;
}

export interface AuthConfig {
  /**
   * none     - the API needs no token
   * static   - ACCESS_TOKEN comes from the env file or a CI secret
   * password - POST email + password to `loginPath`, read the token from the reply
   * browser  - sign in through a login page (SSO) and read the token from a cookie
   */
  strategy: 'none' | 'static' | 'password' | 'browser';
  /** password: relative to BASE_URL. browser: relative to BASE_UI_URL, or a full URL. */
  loginPath?: string;
  /** Cookie that holds the access token, for UI tests and the browser strategy. */
  cookieName: string;
  cookies: BrowserValue[];
  /** localStorage key that also gets the token. Leave out if the app does not use it. */
  localStorageKey?: string;
  localStorage: BrowserValue[];
}

export interface ModuleConfig {
  name: string;
  displayName: string;
  auth: AuthConfig;
  timeouts: Partial<Record<TestType, number>>;
  dir: string;
  /** Test types that have a folder in this module. */
  types: TestType[];
}

const STRATEGIES = ['none', 'static', 'password', 'browser'];

export function loadModule(dir: string): ModuleConfig {
  const file = path.join(dir, 'module.json');
  let raw: any;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${file}: ${(error as Error).message}`);
  }

  const name = path.basename(dir);
  if (!/^[a-z][a-z0-9-]*$/.test(name)) {
    throw new Error(`Module folder "${name}" must use lower-case letters, numbers and dashes`);
  }
  const auth = raw.auth ?? {};
  const strategy = auth.strategy ?? 'static';
  if (!STRATEGIES.includes(strategy)) {
    throw new Error(`${file}: auth.strategy "${strategy}" is not one of ${STRATEGIES.join(', ')}`);
  }
  if ((strategy === 'password' || strategy === 'browser') && !auth.loginPath) {
    throw new Error(`${file}: auth.loginPath is required for the "${strategy}" strategy`);
  }

  return {
    name,
    displayName: raw.displayName ?? name,
    auth: { cookieName: 'accessToken', cookies: [], localStorage: [], ...auth, strategy },
    timeouts: raw.timeouts ?? {},
    dir,
    types: TEST_TYPES.filter((type) => fs.existsSync(path.join(dir, type))),
  };
}

/** Every folder in modules/ that has a module.json. Nothing has to be registered by hand. */
export function discoverModules(modulesDir = MODULES_DIR): ModuleConfig[] {
  return fs
    .readdirSync(modulesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(modulesDir, e.name, 'module.json')))
    .map((e) => loadModule(path.join(modulesDir, e.name)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getModule(name: string, modulesDir = MODULES_DIR): ModuleConfig {
  const found = discoverModules(modulesDir).find((m) => m.name === name);
  if (!found) {
    const known = discoverModules(modulesDir).map((m) => m.name).join(', ');
    throw new Error(`Unknown module "${name}". Known modules: ${known}`);
  }
  return found;
}
