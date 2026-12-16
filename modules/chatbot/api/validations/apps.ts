import { expect } from '../../../../core/fixtures';
import { expectIsoDate, expectUuid } from '../../../../core/utils/checks';
import type { AppInput } from '../datasets/apps';

export interface ChatApp extends AppInput {
  id: string;
  restricted: boolean;
  status: string;
  createdAt: string;
}

export function expectApp(app: ChatApp, input: AppInput) {
  expectUuid(app.id);
  expectIsoDate(app.createdAt);
  expect(app).toMatchObject({ ...input, description: input.description ?? '', restricted: false });
}
