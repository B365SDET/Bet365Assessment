import type { Page } from "@playwright/test";
import { BasePage } from "./BasePage";
import { CategorySidebar } from "./components/CategorySidebar";
import { ProductCard } from "./components/ProductCard";

/** Home page of automationexercise.com: composed of reusable components. */
export class HomePage extends BasePage {
    protected readonly path = "/";
    readonly categories: CategorySidebar;

    constructor(page: Page) {
        super(page);
        this.categories = new CategorySidebar(page);
    }

    /** A product tile in the "Features Items" grid, matched on its exact product name. */
    product(productName: string): ProductCard {
        return new ProductCard(this.page, productName);
    }
}
