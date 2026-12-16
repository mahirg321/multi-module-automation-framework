import { test as base } from '../../../core/fixtures';
import { expectJson } from '../../../core/utils/checks';
import { newContact, type ContactInput } from './datasets/contacts';
import type { Contact } from './validations/contacts';

export { expect } from '../../../core/fixtures';

/** `createContact` makes the data a test needs and removes it afterwards, also when the test fails. */
export const test = base.extend<{ createContact: (overrides?: Partial<ContactInput>) => Promise<Contact> }>({
  createContact: async ({ client }, use) => {
    const ids: string[] = [];
    await use(async (overrides) => {
      const contact = await expectJson<Contact>(await client.post('contacts', { data: newContact(overrides) }), 201);
      ids.push(contact.id);
      return contact;
    });
    for (const id of ids) await client.delete(`contacts/${id}`); // 404 is fine, the test may have deleted it
  },
});
