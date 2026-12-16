/** Every read-only list works the same way: add a line here and it gets the full set of tests. */
export const resources = [
  { path: 'funds', fields: ['code', 'name', 'type'] },
  { path: 'awards', fields: ['code', 'name', 'status'] },
  { path: 'cost-centers', fields: ['code', 'name', 'region'] },
];
