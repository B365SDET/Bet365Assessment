import type { Locator, Page } from '@playwright/test';

export class HomePage {
  private readonly menToggle: Locator;
  private readonly menPanel: Locator;

  private readonly firstProduct: Locator;
  readonly cartModal: Locator;

  constructor(private readonly page: Page) {
    this.menToggle = page.locator('a[href="#Men"]');
    this.menPanel = page.locator('#Men');
    this.firstProduct = page.locator('.features_items .productinfo').first();
    this.cartModal = page.locator('#cartModal');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async expandMenCategory(): Promise<void> {
    await this.menToggle.click();
  }

  menCategory(name: RegExp): Locator {
    return this.menPanel.getByRole('link', { name });
  }

  async addFirstProductToCart(): Promise<string> {
    const name = await this.firstProduct.locator('p').innerText();
    await this.firstProduct.getByText('Add to cart', { exact: true }).click();
    return name.trim();
  }

  async viewCart(): Promise<void> {
    await this.cartModal.getByRole('link', { name: /view cart/i }).click();
  }
}
