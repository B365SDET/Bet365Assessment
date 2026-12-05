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
}
