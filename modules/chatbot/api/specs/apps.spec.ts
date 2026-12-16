import { test, expect } from '../fixtures';
import { expectJson, expectPaged, expectStatus } from '../../../../core/utils/checks';
import { newApp, validApps } from '../datasets/apps';
import { expectApp } from '../validations/apps';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

test('creates an app that can be read back', { tag: ['@smoke', '@p0'] }, async ({ client, createApp }) => {
  const input = newApp();
  const app = await createApp(input);
  expectApp(app, input);
  expect(await expectJson(await client.get(`apps/${app.id}`))).toEqual(app);
});

for (const { reason, input } of validApps) {
  test(`creates an app with ${reason}`, { tag: '@regression' }, async ({ createApp }) => {
    const full = newApp(input);
    expectApp(await createApp(full), full);
  });
}

for (const field of ['name', 'email'] as const) {
  test(`is rejected without ${field}`, { tag: '@regression' }, async ({ client }) => {
    const { [field]: _, ...input } = newApp();
    const body = await expectJson(await client.post('apps', { data: input }), 400);
    expect(body.error.message).toContain(field);
  });
}

test('new apps are in the list', { tag: '@regression' }, async ({ client, createApp }) => {
  const [first, second] = [await createApp(), await createApp()];
  const body = await expectJson(await client.get('apps', { params: { pageSize: 100 } }));
  expectPaged(body);
  expect(body.data.map((app: any) => app.id)).toEqual(expect.arrayContaining([first.id, second.id]));
});

test('an update is saved and leaves other fields alone', { tag: '@regression' }, async ({ client, createApp }) => {
  const app = await createApp();
  await expectJson(await client.patch(`apps/${app.id}`, { data: { description: 'first' } }));
  await expectJson(await client.patch(`apps/${app.id}`, { data: { description: 'second' } }));
  expect(await expectJson(await client.get(`apps/${app.id}`))).toEqual({ ...app, description: 'second' });
});

test('restricted context switches on and off, for one app only', { tag: '@regression' }, async ({ client, createApp }) => {
  const [app, other] = [await createApp(), await createApp()];
  const path = `apps/${app.id}/restricted-context`;
  for (const restricted of [true, false, true]) {
    await expectJson(await client.post(path));
    expect(await expectJson(await client.get(path))).toEqual({ id: app.id, restricted });
  }
  expect((await expectJson(await client.get(`apps/${other.id}`))).restricted).toBe(false);
});

test('reports the status of an app', { tag: '@regression' }, async ({ client, createApp }) => {
  const { id } = await createApp();
  expect(await expectJson(await client.get(`apps/${id}/status`))).toEqual({ id, status: 'ready' });
});

for (const path of ['', '/status', '/restricted-context']) {
  test(`an unknown app gives 404 on apps/:id${path}`, { tag: '@regression' }, async ({ client }) => {
    await expectStatus(await client.get(`apps/${UNKNOWN_ID}${path}`), 404);
  });
}

test('apps need a token', { tag: ['@smoke', '@p0'] }, async ({ anonymousClient }) => {
  await expectStatus(await anonymousClient.get('apps'), 401);
});
