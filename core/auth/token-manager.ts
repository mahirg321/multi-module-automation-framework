import fs from 'node:fs';
import path from 'node:path';
import { ROOT, type ModuleConfig } from '../config/modules';
import type { Settings } from '../config/env';
import { isExpired } from './jwt';
import { withFileLock } from './file-lock';
import { loginWithBrowser, loginWithPassword, type Tokens } from './login';

const cacheDir = () => process.env.AUTH_CACHE_DIR || path.join(ROOT, '.auth');

export class TokenManager {
  private readonly file: string;

  constructor(
    private readonly mod: ModuleConfig,
    private readonly settings: Settings,
    private readonly headed = false,
  ) {
    this.file = path.join(cacheDir(), `${mod.name}.${settings.env}.json`);
  }

  get canRefresh() {
    return this.mod.auth.strategy === 'password' || this.mod.auth.strategy === 'browser';
  }

  /** A token that is not expired. Signs in when there is none. */
  async get(): Promise<string | undefined> {
    const { strategy } = this.mod.auth;
    if (strategy === 'none') return undefined;

    if (strategy === 'static') {
      const token = this.settings.get('ACCESS_TOKEN');
      const where = `${this.mod.name}/${this.settings.env}`;
      if (!token) throw new Error(`ACCESS_TOKEN is not set for ${where}`);
      if (isExpired(token, 0)) throw new Error(`ACCESS_TOKEN for ${where} has expired. Put a new one in the env file`);
      return token;
    }

    const cached = this.read();
    return cached && !isExpired(cached.accessToken) ? cached.accessToken : this.refresh(cached?.accessToken);
  }

  /**
   * Replaces `rejected`. If another worker already replaced it while this one waited for the
   * lock, the new token is used and nobody signs in twice.
   */
  async refresh(rejected?: string): Promise<string> {
    if (!this.canRefresh) throw new Error(`${this.mod.name} uses a ${this.mod.auth.strategy} token, it cannot be refreshed`);
    return withFileLock(this.file, async () => {
      const cached = this.read();
      if (cached && cached.accessToken !== rejected && !isExpired(cached.accessToken)) return cached.accessToken;

      const tokens =
        this.mod.auth.strategy === 'password'
          ? await loginWithPassword(this.mod, this.settings)
          : await loginWithBrowser(this.mod, this.settings, this.headed);
      fs.writeFileSync(this.file, JSON.stringify(tokens), { mode: 0o600 });
      return tokens.accessToken;
    });
  }

  private read(): Tokens | undefined {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      return undefined;
    }
  }
}
