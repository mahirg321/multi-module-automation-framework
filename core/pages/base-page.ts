import { expect, type Locator, type Page } from '@playwright/test';

/** Parent of every page object. `path` is relative to BASE_UI_URL, without a leading slash. */
export abstract class BasePage {
  protected abstract readonly path: string;

  constructor(readonly page: Page) {}

  /** Something that is only visible once the page can be used. */
  protected abstract ready(): Locator;

  async open() {
    await this.page.goto(this.path);
    await this.waitUntilReady();
  }

  async waitUntilReady() {
    await expect(this.ready()).toBeVisible();
  }
}
