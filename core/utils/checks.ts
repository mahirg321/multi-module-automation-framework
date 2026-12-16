import { expect, type APIResponse } from '@playwright/test';

/** Checks the status and returns the body. The body is part of the message when it fails. */
export async function expectJson<T = any>(response: APIResponse, status = 200): Promise<T> {
  await expectStatus(response, status);
  expect(response.headers()['content-type']).toContain('application/json');
  return response.json();
}

export async function expectStatus(response: APIResponse, status: number) {
  if (response.status() !== status) {
    throw new Error(`${response.url()}: expected ${status}, got ${response.status()}\n${(await response.text()).slice(0, 1000)}`);
  }
}

export function expectUuid(value: unknown) {
  expect(value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
}

export function expectIsoDate(value: unknown) {
  expect(value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  expect(Number.isNaN(Date.parse(value as string))).toBe(false);
}

export interface Paged<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export function expectPaged(body: Paged<unknown>) {
  const { page, pageSize, total, totalPages } = body.pagination;
  expect(totalPages).toBe(Math.ceil(total / pageSize));
  expect(body.data).toHaveLength(Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize)));
}
