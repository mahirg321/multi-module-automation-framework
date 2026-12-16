import type { BrowserContext } from '@playwright/test';
import type { BrowserValue, ModuleConfig } from '../config/modules';
import type { Settings } from '../config/env';

/** Puts the token where the app expects it, so UI tests start signed in. */
export async function signInContext(context: BrowserContext, mod: ModuleConfig, settings: Settings, token: string) {
  const url = new URL(settings.baseUiUrl!);
  const resolve = ({ name, value, fromEnv }: BrowserValue) => {
    const resolved = value ?? (fromEnv && settings.get(fromEnv));
    if (!resolved) throw new Error(`${mod.name}: no value for "${name}" (${fromEnv ?? 'value'})`);
    return { name, value: resolved };
  };

  await context.addCookies(
    [{ name: mod.auth.cookieName, value: token }, ...mod.auth.cookies.map(resolve)].map((cookie) => ({
      ...cookie,
      domain: url.hostname,
      path: '/',
      secure: url.protocol === 'https:',
      sameSite: 'Lax' as const,
    })),
  );

  const items = mod.auth.localStorage.map(resolve);
  if (mod.auth.localStorageKey) items.push({ name: mod.auth.localStorageKey, value: token });
  if (items.length) {
    await context.addInitScript(
      ({ origin, items }) => {
        if (location.origin !== origin) return; // never hand the token to another site
        for (const { name, value } of items) localStorage.setItem(name, value);
      },
      { origin: url.origin, items },
    );
  }
}
