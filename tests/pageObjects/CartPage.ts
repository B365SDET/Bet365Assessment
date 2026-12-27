import type { Locator, Page } from '@playwright/test';

export class CartPage {
  private readonly emptyCartMessage: Locator;
  private readonly rows: Locator;


  constructor(private readonly page: Page) {
    this.emptyCartMessage = page.getByText("Cart is empty!");
    this.rows = page.locator('#cart_info_table tbody tr');
  }

  productRow(name: string): Locator {
    return this.rows.filter({
      has: this.page.getByRole('link', { name, exact: true }),
    });
  }

  productQuantity(name: string): Locator {
    return this.productRow(name).locator('.cart_quantity button');
  }
}
