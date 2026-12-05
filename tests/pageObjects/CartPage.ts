import { Locator, Page } from "@playwright/test";

/** Shopping cart page (/view_cart). */
export class CartPage {
    readonly page: Page;
    readonly rows: Locator;
    /** "Cart is empty! Click here to buy products." */
    readonly emptyCartMessage: Locator;

    constructor(page: Page) {
        this.page = page;
        this.rows = page.locator("#cart_info_table tbody tr");
        this.emptyCartMessage = page.locator("#empty_cart");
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
            removeButton: row.locator(".cart_quantity_delete"),
        };
    }

    /**
     * Removes a product and waits for the server to confirm it.
     *
     * The site binds the remove handler in /static/js/cart.js, the LAST script on the page, directly
     * on the buttons. A click that lands after the row is rendered but before that script runs is
     * silently ignored (seen as intermittent failures under --repeat-each). So: wait for the `load`
     * event (all scripts executed), then click and wait for the delete_cart response together.
     */
    async removeProduct(productName: string) {
        await this.page.waitForLoadState("load");
        await Promise.all([
            this.page.waitForResponse(r => r.url().includes("/delete_cart/") && r.ok()),
            this.row(productName).removeButton.click(),
        ]);
    }
}

/** Parses a displayed price such as "Rs. 500" into a number. */
export function parsePrice(text: string): number {
    const match = text.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
    if (!match) throw new Error(`Cannot parse price from "${text}"`);
    return Number(match[1]);
}
