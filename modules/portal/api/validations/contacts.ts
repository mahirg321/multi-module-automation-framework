import { expect } from '../../../../core/fixtures';
import { expectIsoDate, expectUuid } from '../../../../core/utils/checks';
import type { ContactInput } from '../datasets/contacts';

export interface Contact extends ContactInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export function expectContact(contact: Contact, expected: Partial<ContactInput> = {}) {
  expectUuid(contact.id);
  expectIsoDate(contact.createdAt);
  expectIsoDate(contact.updatedAt);
  expect(contact).toMatchObject(expected);
}
