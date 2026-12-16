/** npm run new:module -- orders --type api --type ui */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, type TestType } from '../core/config/modules';
import { scaffoldModule } from './scaffold';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { type: { type: 'string', multiple: true, short: 't', default: ['api'] } },
});
if (!positionals[0]) throw new Error('Usage: npm run new:module -- <name> [--type api] [--type ui] [--type performance]');

const dir = path.relative(ROOT, scaffoldModule(positionals[0], values.type as TestType[]));
console.log(`Created ${dir}
Next:
  1. cp ${dir}/envs/.env.example ${dir}/envs/.env.staging   and fill it in
  2. choose how to sign in: "auth" in ${dir}/module.json
  3. npm run modules -- --module ${positionals[0]} --env staging`);
