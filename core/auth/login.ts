import { chromium, request } from '@playwright/test';
import type { ModuleConfig } from '../config/modules';
import type { Settings } from '../config/env';

export interface Tokens {
  accessToken: string;
  refreshToken?: string;
}

function credentials(settings: Settings) {
  const email = settings.get('USER_EMAIL');
  const password = settings.get('USER_PASSWORD');
  if (!email || !password) {
    throw new Error(`USER_EMAIL and USER_PASSWORD are needed to sign in to ${settings.module}/${settings.env}`);
  }
  return { email, password };
}

export async function loginWithPassword(mod: ModuleConfig, settings: Settings): Promise<Tokens> {
  const api = await request.newContext({ baseURL: settings.baseUrl });
  try {
    const response = await api.post(mod.auth.loginPath!, { data: credentials(settings) });
    if (!response.ok()) throw new Error(`Sign-in to ${mod.name}/${settings.env} failed with ${response.status()}`);
    const body = await response.json();
    const accessToken = body.accessToken ?? body.access_token ?? body.token;
    if (!accessToken) throw new Error(`Sign-in to ${mod.name}/${settings.env} returned no access token`);
    return { accessToken, refreshToken: body.refreshToken ?? body.refresh_token };
  } finally {
    await api.dispose();
  }
}

/**
 * Signs in through a login page that asks for the email first and the password next,
 * which is how Microsoft Entra and most SSO pages work. Accounts with MFA cannot be automated:
 * use a test account without it, or the `static` strategy.
 */
export async function loginWithBrowser(mod: ModuleConfig, settings: Settings, headed = false): Promise<Tokens> {
  const { email, password } = credentials(settings);
  const loginUrl = new URL(mod.auth.loginPath!, settings.baseUiUrl ?? settings.baseUrl).href;
  const browser = await chromium.launch({ headless: !headed });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const tokenCookie = async () => (await context.cookies()).find((c) => c.name === mod.auth.cookieName);

    await page.goto(loginUrl);
    await page.locator('input[type="email"]').first().fill(email);
    await page.getByRole('button', { name: /next|continue/i }).click();
    await page.locator('input[type="password"]').first().fill(password);
    await page.getByRole('button', { name: /sign in|log in/i }).click();

    // "Stay signed in?" is only shown sometimes, so look for it while waiting for the token
    const staySignedIn = page.getByRole('button', { name: /^(yes|no)$/i }).first();
    const deadline = Date.now() + 60_000;
    let cookie = await tokenCookie();
    while (!cookie && Date.now() < deadline) {
      if (await staySignedIn.isVisible().catch(() => false)) await staySignedIn.click().catch(() => {});
      await page.waitForTimeout(200);
      cookie = await tokenCookie();
    }
    if (!cookie) {
      throw new Error(`No "${mod.auth.cookieName}" cookie after signing in to ${mod.name}/${settings.env}`);
    }
    return { accessToken: cookie.value };
  } finally {
    await browser.close();
  }
}
