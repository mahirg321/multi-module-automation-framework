import { expect, type Page } from '@playwright/test';
import { BasePage } from '../../../../core/pages/base-page';

export class InboxPage extends BasePage {
  protected readonly path = 'inbox';
  readonly messages = this.page.getByRole('list', { name: 'Messages' });
  readonly subjects = this.messages.getByRole('button');
  readonly search = this.page.getByRole('searchbox', { name: 'Search' });
  readonly openedMessage = this.page.getByRole('article', { name: 'Message' });

  constructor(page: Page) {
    super(page);
  }

  protected ready() {
    return this.page.getByRole('heading', { name: 'Inbox' });
  }

  override async waitUntilReady() {
    await super.waitUntilReady();
    await this.waitForMessages();
  }

  async waitForMessages() {
    await expect(this.messages).toHaveAttribute('aria-busy', 'false');
  }

  tab(name: 'Open' | 'Closed') {
    return this.page.getByRole('tab', { name });
  }

  async showTab(name: 'Open' | 'Closed') {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveAttribute('aria-selected', 'true');
    await this.waitForMessages();
  }
}
