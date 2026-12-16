import { test, expect } from '../../../core/fixtures';
import { runLoad } from '../../../core/utils/load';
import { pdf } from '../data/files';

test('100 uploads, 10 at a time, stay fast', { tag: '@performance' }, async ({ client, settings }) => {
  const maxP95 = Number(settings.get('UPLOAD_P95_MS') ?? 2000);
  const file = pdf('qa-auto load.pdf', 50);
  const result = await runLoad({ requests: 100, concurrency: 10 }, async () =>
    (await client.post('documents', { multipart: { file } })).status() === 201,
  );
  expect(result.failed).toBe(0);
  expect(result.p95).toBeLessThan(maxP95);
});
