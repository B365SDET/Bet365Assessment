import { expect, type Locator, type Page } from "@playwright/test";
import { healing } from "../../support/selfHealing";

export type CategoryName = "Women" | "Men" | "Kids";

/** Left-hand "Category" accordion. Note: the site's own id is misspelled "accordian". */
export class CategorySidebar {
    readonly root: Locator;

    constructor(private readonly page: Page) {
        this.root = page.locator("#accordian");
    }

    /** The heading (e.g. "Men") that expands/collapses a category panel. */
    private toggle(category: CategoryName) {
        return healing(this.page, `Category sidebar toggle "${category}"`, [
            { name: `css: #accordian a[data-toggle='collapse'][href='#${category}']`, locate: () => this.root.locator(`a[data-toggle='collapse'][href='#${category}']`) },
            { name: `role: link "${category}" in sidebar`, locate: () => this.root.getByRole("link", { name: category, exact: true }) },
            { name: `text: "${category}" in .panel-title`, locate: () => this.root.locator(".panel-title").getByText(category, { exact: true }) },
        ]);
    }

    /** The collapsible panel holding a category's sub-categories. */
    panel(category: CategoryName): Locator {
        return this.root.locator(`#${category}`);
    }

    /** Sub-category links (e.g. "Tshirts", "Jeans") inside a category panel. */
    subCategoryLinks(category: CategoryName): Locator {
        return this.panel(category).locator("li a");
    }

    /** Expands a category and waits for the Bootstrap collapse animation to FINISH ("collapsing" -> "collapse in"). */
    async expand(category: CategoryName) {
        await this.toggle(category).click();
        await expect(this.panel(category)).toHaveClass(/\bin\b/);
    }
}
