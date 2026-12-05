import { test, type Locator, type Page } from "@playwright/test";
import { claudeSuggester, captureSanitisedHtml, isAiHealingEnabled, type AiSuggester } from "./aiLocatorSuggester";

/**
 * Self-healing locators.
 *
 * Each element is described by an ORDERED list of strategies: the first is the primary locator,
 * the rest are fallbacks that use different signals (role, visible text, other attributes), so a
 * single markup change rarely breaks all of them at once.
 *
 * Rules that keep healing honest:
 *  1. Every heal is recorded (test annotation + attachment + console warning) and shown in the
 *     reports, so the page object gets fixed instead of silently drifting.
 *  2. When EVERY strategy fails the test fails. If AI healing is enabled, Claude suggests a
 *     selector, which is validated and reported for review but never used to pass the test.
 */

export interface LocatorStrategy {
    /** Shown in reports, e.g. `css: #cartModal` or `role: button "Continue Shopping"`. */
    name: string;
    locate: () => Locator;
}

export interface SelfHealingOptions {
    /** How long to wait for ANY strategy to match. Defaults to 10s. */
    timeout?: number;
    /** Override the AI suggester (used by the framework tests with a stub). */
    aiSuggester?: AiSuggester;
}

export class SelfHealingLocator {
    constructor(
        private readonly page: Page,
        readonly description: string,
        private readonly strategies: LocatorStrategy[],
        private readonly options: SelfHealingOptions = {},
    ) {
        if (strategies.length === 0) throw new Error(`${description}: at least one locator strategy is required`);
    }

    /** Resolves to the first strategy that matches, recording a heal when it is not the primary. */
    async resolve(): Promise<Locator> {
        const locators = this.strategies.map(s => s.locate());
        const anyStrategy = locators.reduce((combined, next) => combined.or(next));

        try {
            // Wait for whichever strategy appears first, so a broken primary costs no extra time.
            await anyStrategy.first().waitFor({ state: "attached", timeout: this.options.timeout ?? 10_000 });
        } catch {
            return this.failWithSuggestion();
        }

        for (let i = 0; i < locators.length; i++) {
            if (await locators[i].count() > 0) {
                if (i > 0) await this.recordHeal(i);
                return locators[i];
            }
        }
        return this.failWithSuggestion();
    }

    async click() {
        await (await this.resolve()).click();
    }

    private async recordHeal(usedIndex: number) {
        const failed = this.strategies.slice(0, usedIndex).map(s => s.name);
        const used = this.strategies[usedIndex].name;
        const description = `${this.description}: primary locator failed (${failed.join("; ")}); healed with "${used}". Update the page object.`;
        console.warn(`[self-heal] ${description}`);
        const info = test.info();
        info.annotations.push({ type: "self-heal", description });
        await info.attach(`self-heal: ${this.description}`, {
            contentType: "application/json",
            body: JSON.stringify({ element: this.description, failed, healedWith: used, url: this.page.url() }, null, 2),
        });
    }

    private async failWithSuggestion(): Promise<never> {
        const tried = this.strategies.map(s => s.name);
        const base = `Self-healing could not find "${this.description}". Tried: ${tried.join("; ")}.`;
        const suggester = this.options.aiSuggester ?? (isAiHealingEnabled() ? claudeSuggester : undefined);
        if (!suggester) {
            throw new Error(`${base} (AI suggestions are off: set AI_HEALING=on with Anthropic credentials to get one.)`);
        }

        const info = test.info();
        info.setTimeout(info.timeout + 120_000); // room for the model call without eating the test's own budget

        let note: string;
        try {
            const suggestion = await suggester({
                description: this.description,
                triedStrategies: tried,
                pageUrl: this.page.url(),
                html: await captureSanitisedHtml(this.page),
            });
            if (suggestion) {
                const matches = await this.page.locator(suggestion.selector).count().catch(() => -1);
                const validity = matches === 1 ? "matches exactly 1 element" : matches < 0 ? "is not a valid selector" : `matches ${matches} elements`;
                note = `AI suggestion (NOT applied; review and add to the page object): ${suggestion.selector}, which ${validity}; ` +
                    `confidence ${suggestion.confidence}. ${suggestion.reasoning}`;
                await info.attach(`ai-heal-suggestion: ${this.description}`, {
                    contentType: "application/json",
                    body: JSON.stringify({ element: this.description, tried, ...suggestion, matches, url: this.page.url() }, null, 2),
                });
            } else {
                note = "AI could not suggest a locator.";
            }
        } catch (error) {
            note = `AI suggestion failed: ${(error as Error).message}`;
        }
        info.annotations.push({ type: "ai-heal-suggestion", description: `${this.description}: ${note}` });
        throw new Error(`${base} ${note}`);
    }
}

/** Convenience factory used by page objects. */
export function healing(page: Page, description: string, strategies: LocatorStrategy[], options?: SelfHealingOptions) {
    return new SelfHealingLocator(page, description, strategies, options);
}
