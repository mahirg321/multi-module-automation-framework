import { faker } from '@faker-js/faker';

export interface ContactInput {
  name: string;
  email: string;
  phone?: string;
}

/** The qa-auto prefix makes leftovers easy to find if a run is stopped half way. */
export const newContact = (overrides: Partial<ContactInput> = {}): ContactInput => ({
  name: `qa-auto ${faker.person.fullName()}`,
  email: `qa-auto-${faker.string.uuid()}@example.test`,
  phone: faker.phone.number({ style: 'international' }),
  ...overrides,
});

export const invalidContacts: { reason: string; input: Record<string, unknown> }[] = [
  { reason: 'name is missing', input: { email: 'a@example.test' } },
  { reason: 'name is only spaces', input: { name: '   ', email: 'a@example.test' } },
  { reason: 'email is missing', input: { name: 'Asha' } },
  { reason: 'email has no domain', input: { name: 'Asha', email: 'asha@' } },
];
