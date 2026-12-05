import type { Page } from "@playwright/test";
import { healing, type LocatorStrategy } from "../support/selfHealing";

/**
 * Base class for page objects: owns the Page, the page's route, and navigation.
 * Page objects expose intent-level actions and Locators; assertions stay in the specs.
 */
export abstract class BasePage {
    /** Route relative to baseURL, e.g. "/" or "/view_cart". */
    protected abstract readonly path: string;

    constructor(readonly page: Page) {}

    async goto() {
        await this.page.goto(this.path);
    }

    /** Self-healing locator for an element of this page (see tests/support/selfHealing.ts). */
    protected heal(description: string, strategies: LocatorStrategy[]) {
        return healing(this.page, description, strategies);
    }
}
