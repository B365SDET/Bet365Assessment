import type { Locator, Page } from "@playwright/test";
import { healing } from "../../support/selfHealing";
import { parsePrice } from "../../support/price";
import { CartModal } from "./CartModal";

/** A product tile in the home page's "Features Items" grid, identified by exact product name. */
export class ProductCard {
    readonly root: Locator;

    constructor(private readonly page: Page, readonly productName: string) {
        this.root = page
            .locator(".features_items .productinfo")
            .filter({ has: page.locator("p").getByText(productName, { exact: true }) });
    }

    /** Price as displayed, e.g. "Rs. 500". */
    async priceText(): Promise<string> {
        return (await this.root.locator("h2").innerText()).trim();
    }

    async price(): Promise<number> {
        return parsePrice(await this.priceText());
    }

    /** Clicks "Add to cart" and waits for the confirmation modal (shown only after the server confirmed). */
    async addToCart(): Promise<CartModal> {
        await healing(this.page, `"Add to cart" button for "${this.productName}"`, [
            { name: "css: .productinfo .add-to-cart", locate: () => this.root.locator(".add-to-cart") },
            { name: 'text: "Add to cart" in product card', locate: () => this.root.getByText("Add to cart", { exact: true }) },
            {
                name: `css: .product-image-wrapper (name) [data-product-id]`,
                locate: () => this.page.locator(".product-image-wrapper")
                    .filter({ has: this.page.getByText(this.productName, { exact: true }) })
                    .locator("[data-product-id]").first(),
            },
        ]).click();
        const modal = new CartModal(this.page);
        await modal.waitUntilVisible();
        return modal;
    }
}
