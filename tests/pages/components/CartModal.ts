import { expect, type Locator, type Page } from "@playwright/test";
import { healing } from "../../support/selfHealing";

/** "Added!" confirmation modal shown after a product is added to the cart. */
export class CartModal {
    private readonly rootHealing;

    constructor(private readonly page: Page) {
        this.rootHealing = healing(page, "Cart confirmation modal", [
            { name: "css: #cartModal", locate: () => page.locator("#cartModal") },
            { name: 'css: .modal containing "Added!"', locate: () => page.locator(".modal").filter({ hasText: "Added!" }) },
        ]);
    }

    get root(): Locator {
        return this.page.locator("#cartModal");
    }

    get title(): Locator {
        return this.root.locator(".modal-title");
    }

    get message(): Locator {
        return this.root.locator(".modal-body p").first();
    }

    /** Waits for the modal: the site shows it only after the add_to_cart request succeeded. */
    async waitUntilVisible() {
        await expect(await this.rootHealing.resolve()).toBeVisible();
    }

    async viewCart() {
        await healing(this.page, 'Cart modal "View Cart" link', [
            { name: 'role: link "View Cart"', locate: () => this.root.getByRole("link", { name: "View Cart" }) },
            { name: "css: #cartModal a[href='/view_cart']", locate: () => this.root.locator("a[href='/view_cart']") },
        ]).click();
    }

    /** Closes the modal and waits until it is gone, so the next click is not intercepted. */
    async continueShopping() {
        await healing(this.page, 'Cart modal "Continue Shopping" button', [
            { name: 'role: button "Continue Shopping"', locate: () => this.root.getByRole("button", { name: "Continue Shopping" }) },
            { name: "css: #cartModal .close-modal", locate: () => this.root.locator(".close-modal") },
        ]).click();
        await expect(this.root).toBeHidden();
    }
}
