import { test, expect } from '../fixtures';
import { expectIsoDate, expectJson, expectPaged } from '../../../../core/utils/checks';

test('health', { tag: ['@smoke', '@p0'] }, async ({ anonymousClient }) => {
  expect(await expectJson(await anonymousClient.get('health'))).toEqual({ status: 'ok' });
});

for (const status of ['open', 'closed']) {
  test(`messages can be filtered by ${status}`, { tag: '@regression' }, async ({ client }) => {
    const body = await expectJson(await client.get('messages', { params: { status } }));
    expectPaged(body);
    expect(body.data.length).toBeGreaterThan(0);
    for (const message of body.data) expect(message.status).toBe(status);
  });
}

test('the audit log shows every change to a contact, newest first', { tag: '@regression' }, async ({ client, createContact }) => {
  const { id } = await createContact();
  await client.put(`contacts/${id}`, { data: { phone: '+10000000002' } });
  await client.delete(`contacts/${id}`);

  const body = await expectJson(await client.get('audit-logs', { params: { entityId: id } }));
  expect(body.data.map((entry: any) => entry.action)).toEqual(['contact.deleted', 'contact.updated', 'contact.created']);
  for (const entry of body.data) expectIsoDate(entry.at);
});
