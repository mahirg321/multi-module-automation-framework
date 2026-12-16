import { test as base, expect } from '../../../../core/fixtures';
import { InboxPage } from '../pages/inbox-page';

const test = base.extend<{ inbox: InboxPage }>({
  inbox: async ({ page }, use) => {
    const inbox = new InboxPage(page);
    await inbox.open();
    await use(inbox);
  },
});

test('shows the same open messages as the API', { tag: ['@smoke', '@p0'] }, async ({ inbox, client }) => {
  const { data } = await (await client.get('messages', { params: { status: 'open' } })).json();
  await expect(inbox.subjects).toHaveText(data.map((m: any) => m.subject));
});

test('switching tabs changes the list', { tag: '@regression' }, async ({ inbox }) => {
  const open = await inbox.subjects.allTextContents();
  await inbox.showTab('Closed');
  const closed = await inbox.subjects.allTextContents();
  expect(closed.length).toBeGreaterThan(0);
  expect(closed.filter((subject) => open.includes(subject))).toEqual([]);
});

test('search ignores capital letters and can be cleared', { tag: '@regression' }, async ({ inbox }) => {
  const all = await inbox.subjects.allTextContents();
  await inbox.search.fill(all[0].toUpperCase());
  await expect(inbox.subjects).toHaveText([all[0]]);
  await inbox.search.clear();
  await expect(inbox.subjects).toHaveText(all);
});

test('search without a result shows a message', { tag: '@regression' }, async ({ inbox, page }) => {
  await inbox.search.fill('no such message');
  await expect(inbox.subjects).toHaveCount(0);
  await expect(page.getByText('No messages found')).toBeVisible();
});

test('opens a message', { tag: '@regression' }, async ({ inbox }) => {
  const subject = await inbox.subjects.first().textContent();
  await inbox.subjects.first().click();
  await expect(inbox.openedMessage.getByRole('heading')).toHaveText(subject!);
});

test.describe('signed out', () => {
  test.use({ signedIn: false });

  test('the inbox sends you to the sign-in page', { tag: ['@smoke', '@p0'] }, async ({ page }) => {
    await page.goto('inbox');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
