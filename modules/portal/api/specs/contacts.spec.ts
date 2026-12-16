import { test, expect } from '../fixtures';
import { expectJson, expectPaged, expectStatus } from '../../../../core/utils/checks';
import { invalidContacts, newContact } from '../datasets/contacts';
import { expectContact, type Contact } from '../validations/contacts';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

test.describe('Contacts', () => {
  test('creates a contact that can be read back', { tag: ['@smoke', '@p0'] }, async ({ client, createContact }) => {
    const input = newContact();
    const created = await createContact(input);
    expectContact(created, input);
    expect(await expectJson(await client.get(`contacts/${created.id}`))).toEqual(created);
  });

  test('updates only the fields that are sent', { tag: '@regression' }, async ({ client, createContact }) => {
    const contact = await createContact();
    await expectJson(await client.put(`contacts/${contact.id}`, { data: { name: 'qa-auto Renamed' } }));

    const saved = await expectJson<Contact>(await client.get(`contacts/${contact.id}`));
    expectContact(saved, { name: 'qa-auto Renamed', email: contact.email, phone: contact.phone });
    expect(saved.createdAt).toBe(contact.createdAt);
  });

  test('deletes a contact', { tag: '@regression' }, async ({ client, createContact }) => {
    const { id } = await createContact();
    await expectStatus(await client.delete(`contacts/${id}`), 204);
    await expectStatus(await client.get(`contacts/${id}`), 404);
  });

  test('finds a contact by email', { tag: '@regression' }, async ({ client, createContact }) => {
    const contact = await createContact();
    await createContact();
    const found = await expectJson(await client.get('contacts', { params: { search: contact.email } }));
    expectPaged(found);
    expect(found.data).toEqual([contact]);
  });

  test('pages do not repeat or miss contacts', { tag: '@regression' }, async ({ client, createContact }) => {
    const marker = `qa-auto-page-${Date.now()}`;
    const created = [];
    for (let i = 0; i < 5; i++) created.push((await createContact({ name: `${marker} ${i}` })).id);

    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const body = await expectJson(await client.get('contacts', { params: { search: marker, page, pageSize: 2 } }));
      expectPaged(body);
      seen.push(...body.data.map((c: Contact) => c.id));
    }
    expect(seen.toSorted()).toEqual(created.toSorted());
  });

  test('merging keeps the first contact and fills in its missing phone', { tag: '@regression' }, async ({ client, createContact }) => {
    const primary = await createContact({ phone: undefined });
    const duplicate = await createContact({ phone: '+10000000001' });
    await expectJson(await client.post('contacts/merge', { data: { primaryId: primary.id, duplicateId: duplicate.id } }));

    const saved = await expectJson<Contact>(await client.get(`contacts/${primary.id}`));
    expectContact(saved, { email: primary.email, phone: '+10000000001' });
    await expectStatus(await client.get(`contacts/${duplicate.id}`), 404);
  });

  test('a contact cannot be merged with itself', { tag: '@regression' }, async ({ client, createContact }) => {
    const { id } = await createContact();
    await expectStatus(await client.post('contacts/merge', { data: { primaryId: id, duplicateId: id } }), 400);
    await expectStatus(await client.get(`contacts/${id}`), 200);
  });

  test('CSV export keeps commas and quotes in a name', { tag: '@regression' }, async ({ client, createContact }) => {
    const contact = await createContact({ name: 'qa-auto "Ann", Smith' });
    const response = await client.get('contacts/export', { params: { format: 'csv' } });
    await expectStatus(response, 200);
    expect(response.headers()['content-type']).toContain('text/csv');
    expect(await response.text()).toContain(`"${contact.id}","qa-auto ""Ann"", Smith","${contact.email}"`);
  });

  for (const { reason, input } of invalidContacts) {
    test(`is rejected when ${reason}`, { tag: '@regression' }, async ({ client }) => {
      const body = await expectJson(await client.post('contacts', { data: input }), 400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });
  }

  test('the same email cannot be used twice', { tag: '@regression' }, async ({ client, createContact }) => {
    const { email } = await createContact();
    await expectStatus(await client.post('contacts', { data: newContact({ email }) }), 409);
  });

  test('an unknown contact gives 404', { tag: '@regression' }, async ({ client }) => {
    await expectStatus(await client.get(`contacts/${UNKNOWN_ID}`), 404);
  });

  test('contacts need a token', { tag: ['@smoke', '@p0'] }, async ({ anonymousClient }) => {
    await expectStatus(await anonymousClient.get('contacts'), 401);
  });
});
