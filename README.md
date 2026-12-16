# Multi-module automation framework

API, UI and performance tests for many applications in one repo, built on Playwright and TypeScript.

Each application is a **module**: a folder in `modules/`. The framework finds modules by itself and
creates a test project for each one, so adding an application needs no change to the shared code.

## Start

You need Node.js 22 or newer. No accounts or servers are needed: by default the tests run against a
small demo app in this repo.

```bash
npm ci
npx playwright install chromium
npm test
npm run report        # open the HTML report
```

## Run what you need

```bash
npm run modules:list                                        # modules and their test types
npm run modules -- --module portal                          # one module
npm run modules -- --module portal --type api --grep @smoke # only its API smoke tests
npm run modules -- --module portal --env staging            # a real environment
npm run test:api        # also test:ui, test:performance, test:smoke, test:framework
npm run demo            # only start the demo app, then open http://127.0.0.1:4310/portal/inbox
```

`npm run modules` also writes `test-summary.json` and fails when any test fails.

Tags: `@smoke`, `@regression`, `@performance`, `@p0`.

## Folders

```
core/              shared code: settings, sign-in, API client, fixtures, base page, checks
modules/<name>/    one application
  module.json      name, how to sign in, timeouts
  envs/            .env.example, and your own .env.<environment> files (not committed)
  api/             specs/ datasets/ validations/ fixtures.ts
  ui/              specs/ pages/
  performance/
demo/              the demo app
framework-tests/   tests for the framework itself
scripts/           runner, module generator, token refresh, chat message
```

| Module | Tests |
|---|---|
| `portal` | contacts, messages and audit log APIs; inbox UI |
| `chatbot` | create, update, status and restricted context |
| `documents` | PDF upload API and an upload load test |
| `catalog` | read-only lists, generated from one table of resources |

## Add a module

```bash
npm run new:module -- orders --type api --type ui
```

Then copy its `.env.example` to `.env.staging`, fill it in, and run
`npm run modules -- --module orders --env staging`.

Write tests with the shared fixtures. They know which module they are in:

```ts
import { test, expect } from '../../../../core/fixtures';
import { expectJson } from '../../../../core/utils/checks';

test('lists orders', { tag: '@smoke' }, async ({ client }) => {
  const body = await expectJson(await client.get('orders')); // no leading slash
  expect(body.data.length).toBeGreaterThan(0);
});
```

- `client`: API client that is signed in. `anonymousClient`: the same without a token.
- `page`: browser page that is signed in. `test.use({ signedIn: false })` opens it signed out.

## Sign-in

Set `auth.strategy` in `module.json`:

| Strategy | Token comes from |
|---|---|
| `none` | the API needs no token |
| `static` | `ACCESS_TOKEN` in the env file |
| `password` | a login endpoint, with `USER_EMAIL` and `USER_PASSWORD` |
| `browser` | a login page (SSO) that asks for email, then password |

With `password` and `browser`, tokens are refreshed before they expire and after a 401. Workers share
one token, so a run signs in once. `npm run token -- <module> <env> --headed` signs in by hand.

The `browser` strategy is tested against the demo login page only. A real SSO page may need small
changes in `core/auth/login.ts`, and accounts with MFA cannot be automated.

## Settings

A variable named `<MODULE>_<KEY>`, such as `PORTAL_BASE_URL`, wins over the env file. A missing
setting fails the run, so a forgotten value cannot look like a pass.

Tokens, passwords and cookies are hidden in the API logs in the report. Playwright traces are not
filtered, so treat reports from real environments as private.

## CI

`.github/workflows/tests.yml` runs everything against the demo app on each push and pull request.

For real environments, add the secret `MODULE_SETTINGS` with one `KEY=value` per line
(`PORTAL_BASE_URL=https://...`), then start the workflow by hand. Set the repository variable
`TEST_ENV` to run it twice a day as well. Set the secret `NOTIFY_WEBHOOK_URL` to get the result in Slack
or Google Chat.
