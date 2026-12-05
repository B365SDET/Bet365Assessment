import { Locator, Page, expect } from "@playwright/test";

export type CategoryName = "Women" | "Men" | "Kids";

/**
 * Home page of automationexercise.com.
 * Exposes Locators (not raw selector strings) so tests get Playwright's
 * auto-waiting and web-first assertions for free.
 */
export class HomePage {
    readonly page: Page;
    /** Left-hand "Category" sidebar. Note: the site's own id is misspelled "accordian". */
    readonly categorySidebar: Locator;

    constructor(page: Page) {
        this.page = page;
        this.categorySidebar = page.locator("#accordian");
    }

    async goto() {
        await this.page.goto("/");
    }

    /** The clickable heading (e.g. "Men") that expands/collapses a category panel. */
    categoryToggle(category: CategoryName): Locator {
        return this.categorySidebar.locator(`a[data-toggle='collapse'][href='#${category}']`);
    }

    /** The collapsible panel holding a category's sub-categories. */
    categoryPanel(category: CategoryName): Locator {
        return this.categorySidebar.locator(`#${category}`);
    }

    /** Sub-category links (e.g. "Tshirts", "Jeans") inside a category panel. */
    subCategoryLinks(category: CategoryName): Locator {
        return this.categoryPanel(category).locator("li a");
    }

    /**
     * Expands a category and waits for the Bootstrap collapse animation to FINISH
     * (class "collapsing" -> "collapse in"), so callers never assert mid-animation.
     */
    async expandCategory(category: CategoryName) {
        await this.categoryToggle(category).click();
        await expect(this.categoryPanel(category)).toHaveClass(/\bin\b/);
    }

    /** A product card in the "Features Items" grid, matched on its exact product name. */
    productCard(productName: string): Locator {
        return this.page
            .locator(".features_items .productinfo")
            .filter({ has: this.page.locator("p").getByText(productName, { exact: true }) });
    }

    /** Price as displayed on the product card, e.g. "Rs. 500". */
    async productCardPrice(productName: string): Promise<string> {
        return (await this.productCard(productName).locator("h2").innerText()).trim();
    }

    /**
     * Clicks "Add to cart" on a product card and waits for the confirmation modal.
     * Returns the modal so the caller can assert on / navigate from it.
     */
    async addProductToCart(productName: string): Promise<CartModal> {
        await this.productCard(productName).locator(".add-to-cart").click();
        const modal = new CartModal(this.page);
        await expect(modal.root).toBeVisible();
        return modal;
    }
}

/** "Added!" confirmation modal shown after adding a product to the cart. */
export class CartModal {
    readonly root: Locator;
    readonly title: Locator;
    readonly message: Locator;
    readonly viewCartLink: Locator;
    readonly continueShoppingButton: Locator;

    constructor(page: Page) {
        this.root = page.locator("#cartModal");
        this.title = this.root.locator(".modal-title");
        this.message = this.root.locator(".modal-body p").first();
        this.viewCartLink = this.root.getByRole("link", { name: "View Cart" });
        this.continueShoppingButton = this.root.getByRole("button", { name: "Continue Shopping" });
    }

    async viewCart() {
        await this.viewCartLink.click();
    }

    /** Closes the modal and waits until it is gone, so the next click is not intercepted. */
    async continueShopping() {
        await this.continueShoppingButton.click();
        await expect(this.root).toBeHidden();
    }
}
