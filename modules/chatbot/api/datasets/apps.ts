import { faker } from '@faker-js/faker';

export interface AppInput {
  name: string;
  email: string;
  description?: string;
}

export const newApp = (overrides: Partial<AppInput> = {}): AppInput => ({
  name: `qa-auto ${faker.company.name()}`,
  email: `qa-auto-${faker.string.uuid()}@example.test`,
  description: faker.lorem.sentence(),
  ...overrides,
});

export const validApps: { reason: string; input: Partial<AppInput> }[] = [
  { reason: 'a long description', input: { description: 'long text '.repeat(300) } },
  { reason: 'special characters', input: { name: `qa-auto <b>"Ünï" & 日本</b>` } },
  { reason: 'no description', input: { description: undefined } },
];
