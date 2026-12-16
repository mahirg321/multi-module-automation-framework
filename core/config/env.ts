import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import type { ModuleConfig } from './modules';

export const DEFAULT_ENV = 'local';
export const currentEnv = () => process.env.ENV || DEFAULT_ENV;

export interface Settings {
  module: string;
  env: string;
  baseUrl: string;
  baseUiUrl?: string;
  /** Any other key from the env file, with the CI override applied. */
  get(key: string): string | undefined;
}

export const envFile = (mod: ModuleConfig, env: string) => path.join(mod.dir, 'envs', `.env.${env}`);

export const envPrefix = (moduleName: string) => moduleName.toUpperCase().replace(/-/g, '_');

const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`);

/**
 * Settings for one module in one environment.
 *
 * A process variable named <MODULE>_<KEY> (PORTAL_BASE_URL) wins over the env file, so CI can
 * run without files. Values are never written to process.env: with several modules in one run,
 * the second one would get the first one's URL and token.
 */
export function loadSettings(mod: ModuleConfig, env = currentEnv()): Settings {
  const file = envFile(mod, env);
  const values = fs.existsSync(file) ? parse(fs.readFileSync(file)) : {};
  const prefix = envPrefix(mod.name);
  const get = (key: string) => process.env[`${prefix}_${key}`] || values[key] || undefined;

  const baseUrl = get('BASE_URL');
  if (!baseUrl) {
    throw new Error(`BASE_URL is not set for ${mod.name}/${env}. Add it to ${file} or set ${prefix}_BASE_URL`);
  }
  const baseUiUrl = get('BASE_UI_URL');
  return {
    module: mod.name,
    env,
    baseUrl: withSlash(baseUrl),
    baseUiUrl: baseUiUrl && withSlash(baseUiUrl),
    get,
  };
}
