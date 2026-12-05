import { Locator, Page } from "@playwright/test";

/** Shopping cart page (/view_cart). */
export class CartPage {
    readonly page: Page;
    readonly rows: Locator;

    constructor(page: Page) {
        this.page = page;
        this.rows = page.locator("#cart_info_table tbody tr");
    }

    async goto() {
        await this.page.goto("/view_cart");
    }

    /** Cart row for a product, matched on its exact product name. */
    row(productName: string) {
        const row = this.rows.filter({
            has: this.page.locator(".cart_description h4").getByText(productName, { exact: true }),
        });
        return {
            root: row,
            name: row.locator(".cart_description h4"),
            price: row.locator(".cart_price"),
            quantity: row.locator(".cart_quantity"),
            total: row.locator(".cart_total_price"),
        };
    }
}
