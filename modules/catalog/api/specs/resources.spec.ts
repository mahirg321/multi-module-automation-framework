import { test, expect } from '../../../../core/fixtures';
import { expectJson, expectPaged, expectStatus } from '../../../../core/utils/checks';
import { resources } from '../datasets/resources';

for (const { path, fields } of resources) {
  test.describe(path, () => {
    test('lists records', { tag: ['@smoke', '@p0'] }, async ({ client }) => {
      const body = await expectJson(await client.get(path));
      expectPaged(body);
      expect(body.data.length).toBeGreaterThan(0);
      for (const row of body.data) for (const field of ['id', ...fields]) expect(row[field], field).toBeTruthy();
    });

    test('one record is the same as in the list', { tag: '@regression' }, async ({ client }) => {
      const { data } = await expectJson(await client.get(path));
      expect(await expectJson(await client.get(`${path}/${data[0].id}`))).toEqual(data[0]);
    });

    for (const field of fields) {
      test(`unique values of ${field}`, { tag: '@regression' }, async ({ client }) => {
        const { data } = await expectJson(await client.get(path, { params: { pageSize: 100 } }));
        const body = await expectJson(await client.get(`${path}/unique-values/${field}`));
        expect(body.values.toSorted()).toEqual([...new Set(data.map((row: any) => row[field]))].toSorted());
      });
    }

    test('unknown record gives 404', { tag: '@regression' }, async ({ client }) => {
      await expectStatus(await client.get(`${path}/999999`), 404);
    });

    test('needs a token', { tag: '@regression' }, async ({ anonymousClient }) => {
      await expectStatus(await anonymousClient.get(path), 401);
    });
  });
}

for (const [name, value] of [['page', 0], ['pageSize', 0], ['pageSize', 101]] as const) {
  test(`rejects ${name}=${value}`, { tag: '@regression' }, async ({ client }) => {
    await expectStatus(await client.get('funds', { params: { [name]: value } }), 400);
  });
}
