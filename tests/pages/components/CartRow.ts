import type { Locator, Page } from "@playwright/test";
import { healing } from "../../support/selfHealing";

/** One product row in the cart table, identified by exact product name. */
export class CartRow {
    readonly root: Locator;
    readonly name: Locator;
    readonly price: Locator;
    readonly quantity: Locator;
    readonly total: Locator;

    constructor(private readonly page: Page, rows: Locator, readonly productName: string) {
        this.root = rows.filter({
            has: page.locator(".cart_description h4").getByText(productName, { exact: true }),
        });
        this.name = this.root.locator(".cart_description h4");
        this.price = this.root.locator(".cart_price");
        this.quantity = this.root.locator(".cart_quantity");
        this.total = this.root.locator(".cart_total_price");
    }

    /**
     * Removes the product and waits for the server to confirm it.
     *
     * The site binds the remove handler in /static/js/cart.js, the LAST script on the page, directly
     * on the buttons. A click that lands after the row renders but before that script runs is silently
     * ignored (seen as intermittent failures under --repeat-each). So: wait for the `load` event
     * (all scripts executed), then click and wait for the delete_cart response together.
     */
    async remove() {
        const removeButton = healing(this.page, `Remove button for "${this.productName}"`, [
            { name: "css: .cart_quantity_delete", locate: () => this.root.locator(".cart_quantity_delete") },
            { name: "css: .cart_delete a[data-product-id]", locate: () => this.root.locator(".cart_delete a[data-product-id]") },
        ]);
        const button = await removeButton.resolve();
        await this.page.waitForLoadState("load");
        await Promise.all([
            this.page.waitForResponse(r => r.url().includes("/delete_cart/") && r.ok()),
            button.click(),
        ]);
    }
}
