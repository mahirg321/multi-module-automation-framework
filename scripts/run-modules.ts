/**
 * Runs the chosen modules and writes test-summary.json.
 *   npm run modules -- --module portal --type api --env staging --grep @smoke
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { discoverModules, getModule, ROOT, TEST_TYPES, type TestType } from '../core/config/modules';
import { currentEnv, envFile } from '../core/config/env';
import { summarize } from './summary';

const { values } = parseArgs({
  options: {
    module: { type: 'string', multiple: true, short: 'm' },
    type: { type: 'string', multiple: true, short: 't' },
    env: { type: 'string', short: 'e', default: currentEnv() },
    grep: { type: 'string', short: 'g' },
    headed: { type: 'boolean' },
    list: { type: 'boolean' },
  },
});

if (values.list) {
  for (const mod of discoverModules()) console.log(`${mod.name.padEnd(20)} ${mod.types.join(', ') || 'no tests yet'}`);
  process.exit();
}

const wrongType = values.type?.find((type) => !TEST_TYPES.includes(type as TestType));
if (wrongType) throw new Error(`Unknown type "${wrongType}". Use ${TEST_TYPES.join(', ')}`);

const chosen = values.module
  ? values.module.map((name) => getModule(name))
  : discoverModules().filter((mod) => values.env !== 'local' || fs.existsSync(envFile(mod, 'local')));
const projects = chosen.flatMap((mod) =>
  mod.types.filter((type) => !values.type || values.type.includes(type)).map((type) => `${mod.name}-${type}`),
);
if (!projects.length) throw new Error('No tests match this choice');

const results = path.join(ROOT, 'test-results/results.json');
fs.rmSync(results, { force: true }); // never report the previous run

const run = spawnSync(
  process.execPath,
  [
    path.join(ROOT, 'node_modules/@playwright/test/cli.js'),
    'test',
    ...projects.map((project) => `--project=${project}`),
    ...(values.grep ? ['--grep', values.grep] : []),
    ...(values.headed ? ['--headed'] : []),
  ],
  { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ENV: values.env } },
);

if (fs.existsSync(results)) {
  const summary = summarize(JSON.parse(fs.readFileSync(results, 'utf8')), values.env);
  fs.writeFileSync(path.join(ROOT, 'test-summary.json'), JSON.stringify(summary, null, 2));
  console.table(summary.projects);
}
process.exit(run.status ?? 1);
