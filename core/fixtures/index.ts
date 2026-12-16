import { test as base, expect } from '@playwright/test';
import { getModule, type ModuleConfig } from '../config/modules';
import { loadSettings, type Settings } from '../config/env';
import { TokenManager } from '../auth/token-manager';
import { signInContext } from '../auth/browser-session';
import { ApiClient } from '../http/api-client';

export interface FrameworkOptions {
  /** Set by playwright.config.ts for each project. */
  moduleName: string;
}

interface TestFixtures {
  /** API client signed in to the current module. */
  client: ApiClient;
  /** API client without a token, to check that an endpoint is protected. */
  anonymousClient: ApiClient;
  /** Set to false with `test.use({ signedIn: false })` to open pages signed out. */
  signedIn: boolean;
}

interface WorkerFixtures extends FrameworkOptions {
  mod: ModuleConfig;
  settings: Settings;
  tokens: TokenManager;
}

/** The same `test` works for every module: the project decides which one it is. */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  moduleName: ['', { option: true, scope: 'worker' }],
  mod: [async ({ moduleName }, use) => use(getModule(moduleName)), { scope: 'worker' }],
  settings: [async ({ mod }, use) => use(loadSettings(mod)), { scope: 'worker' }],
  tokens: [async ({ mod, settings }, use) => use(new TokenManager(mod, settings)), { scope: 'worker' }],

  client: async ({ playwright, settings, tokens }, use) => {
    const context = await playwright.request.newContext({ baseURL: settings.baseUrl });
    await use(new ApiClient(context, tokens));
    await context.dispose();
  },
  anonymousClient: async ({ playwright, settings }, use) => {
    const context = await playwright.request.newContext({ baseURL: settings.baseUrl });
    await use(new ApiClient(context));
    await context.dispose();
  },

  signedIn: [true, { option: true }],
  baseURL: async ({ settings }, use) => use(settings.baseUiUrl),
  context: async ({ context, mod, settings, tokens, signedIn }, use) => {
    if (!settings.baseUiUrl) throw new Error(`BASE_UI_URL is not set for ${mod.name}/${settings.env}`);
    const token = signedIn ? await tokens.get() : undefined;
    if (token) await signInContext(context, mod, settings, token);
    await use(context);
  },
});

export { expect };
