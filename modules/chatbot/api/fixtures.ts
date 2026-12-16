import { test as base } from '../../../core/fixtures';
import { expectJson } from '../../../core/utils/checks';
import { newApp, type AppInput } from './datasets/apps';
import type { ChatApp } from './validations/apps';

export { expect } from '../../../core/fixtures';

export const test = base.extend<{ createApp: (overrides?: Partial<AppInput>) => Promise<ChatApp> }>({
  createApp: async ({ client }, use) => {
    const ids: string[] = [];
    await use(async (overrides) => {
      const app = await expectJson<ChatApp>(await client.post('apps', { data: newApp(overrides) }), 201);
      ids.push(app.id);
      return app;
    });
    for (const id of ids) await client.delete(`apps/${id}`);
  },
});
