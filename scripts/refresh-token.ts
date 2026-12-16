/** Signs in again and saves the token: npm run token -- portal staging --headed */
import { parseArgs } from 'node:util';
import { getModule } from '../core/config/modules';
import { currentEnv, loadSettings } from '../core/config/env';
import { TokenManager } from '../core/auth/token-manager';
import { tokenExpiry } from '../core/auth/jwt';

const { positionals, values } = parseArgs({ allowPositionals: true, options: { headed: { type: 'boolean' } } });
const [name, env = currentEnv()] = positionals;
if (!name) throw new Error('Usage: npm run token -- <module> [env] [--headed]');

const mod = getModule(name);
const tokens = new TokenManager(mod, loadSettings(mod, env), values.headed);
const current = await tokens.get();
const token = await tokens.refresh(current);
const expiry = tokenExpiry(token);
console.log(`New token for ${name}/${env}${expiry ? `, valid until ${new Date(expiry).toISOString()}` : ''}`);
