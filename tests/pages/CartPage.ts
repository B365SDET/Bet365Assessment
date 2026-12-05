import type { Locator, Page } from "@playwright/test";
import { BasePage } from "./BasePage";
import { CartRow } from "./components/CartRow";

/** Shopping cart page (/view_cart). */
export class CartPage extends BasePage {
    protected readonly path = "/view_cart";
    /** All product rows. Kept as a plain Locator: tests also assert it has 0 rows. */
    readonly rows: Locator;
    /** "Cart is empty! Click here to buy products." */
    readonly emptyCartMessage: Locator;

    constructor(page: Page) {
        super(page);
        this.rows = page.locator("#cart_info_table tbody tr");
        this.emptyCartMessage = page.locator("#empty_cart");
    }

    /** Cart row for a product, matched on its exact product name. */
    row(productName: string): CartRow {
        return new CartRow(this.page, this.rows, productName);
    }
}
