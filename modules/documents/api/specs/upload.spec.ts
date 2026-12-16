import { test, expect } from '../../../../core/fixtures';
import { expectIsoDate, expectJson, expectStatus, expectUuid } from '../../../../core/utils/checks';
import { pdf, textFile } from '../../data/files';

test('uploads a PDF', { tag: ['@smoke', '@p0'] }, async ({ client }) => {
  const file = pdf('qa-auto report.pdf', 5);
  const created = await expectJson(await client.post('documents', { multipart: { file } }), 201);
  expectUuid(created.id);
  expectIsoDate(created.uploadedAt);
  expect(created).toMatchObject({ name: file.name, size: file.buffer.length });
  expect(await expectJson(await client.get(`documents/${created.id}`))).toEqual(created);
});

test('rejects a text file that is named .pdf', { tag: '@regression' }, async ({ client }) => {
  await expectStatus(await client.post('documents', { multipart: { file: textFile('fake.pdf') } }), 415);
});

test('rejects an upload without a file', { tag: '@regression' }, async ({ client }) => {
  await expectStatus(await client.post('documents', { multipart: { note: 'no file' } }), 400);
});

test('uploads need a token', { tag: ['@smoke', '@p0'] }, async ({ anonymousClient }) => {
  await expectStatus(await anonymousClient.post('documents', { multipart: { file: pdf('a.pdf') } }), 401);
});
