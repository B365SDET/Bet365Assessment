import { test, expect } from "@playwright/test";
import { healing } from "../support/selfHealing";
import type { AiSuggester } from "../support/aiLocatorSuggester";
import { meta } from "../support/testMeta";

/**
 * Framework self-tests for self-healing locators, run against local HTML (page.setContent):
 * deterministic, offline, and they prove each healing path does what the reports claim.
 */
const fw = (id: string, title: string, expected: string, testData: string) => meta({
    id, requirement: null, scope: "additional", relatedTo: "Test framework: self-healing locators",
    module: "Framework › Self-healing", layer: "framework", categories: ["functional", "error-handling"],
    priority: "High", preconditions: `Local HTML page (no network): ${title}`, testData, expected,
});

/** Resolves to the rejection error; fails the test if the promise unexpectedly resolves. */
async function failure(promise: Promise<unknown>): Promise<Error> {
    try {
        await promise;
    } catch (error) {
        return error as Error;
    }
    throw new Error("Expected resolve() to fail, but it found an element");
}

const PAGE = `<button id="buy-now" data-test="buy">Buy now</button>`;
const strategies = (page: import("@playwright/test").Page) => [
    { name: "css: #add-to-basket (stale primary)", locate: () => page.locator("#add-to-basket") },
    { name: 'role: button "Buy now"', locate: () => page.getByRole("button", { name: "Buy now" }) },
];

test("primary locator matches: no heal is recorded", fw("TC-FW-01", "primary OK",
    "Element resolves through the primary strategy and no self-heal annotation is added", PAGE),
async ({ page }) => {
    await page.setContent(PAGE);
    const el = await healing(page, "Buy button", [
        { name: "css: #buy-now", locate: () => page.locator("#buy-now") },
        { name: 'role: button "Buy now"', locate: () => page.getByRole("button", { name: "Buy now" }) },
    ]).resolve();
    await expect(el).toHaveText("Buy now");
    expect(test.info().annotations.filter(a => a.type === "self-heal")).toHaveLength(0);
});

test("broken primary heals with a fallback and records the heal", fw("TC-FW-02", "fallback heal",
    "Element resolves through the fallback; a self-heal annotation names the failed and used strategies", PAGE),
async ({ page }) => {
    await page.setContent(PAGE);
    const el = await healing(page, "Buy button", strategies(page)).resolve();
    await expect(el).toHaveAttribute("id", "buy-now");

    const heal = test.info().annotations.find(a => a.type === "self-heal");
    expect(heal?.description).toContain("#add-to-basket");
    expect(heal?.description).toContain('healed with "role: button "Buy now""');
    // Remove the annotation so this EXPECTED heal is not reported as a page-object problem.
    test.info().annotations.splice(test.info().annotations.indexOf(heal!), 1);
});

test("all strategies fail without AI: clear error listing what was tried", fw("TC-FW-03", "no match, AI off",
    "resolve() rejects with an error naming every tried strategy and how to enable AI suggestions", "<p>empty</p>"),
async ({ page }) => {
    await page.setContent("<p>empty</p>");
    const error = await failure(healing(page, "Buy button", strategies(page), { timeout: 500 }).resolve());
    expect(error.message).toContain("could not find \"Buy button\"");
    expect(error.message).toContain("#add-to-basket");
    expect(error.message).toContain("AI_HEALING=on");
});

test("all strategies fail with AI: suggestion is validated and reported, never applied", fw("TC-FW-04", "no match, AI stub",
    "Test still fails; the stubbed AI selector is checked against the page and reported as NOT applied",
    `<a class="cta">Purchase</a> + stub suggester returning "a.cta"`),
async ({ page }) => {
    await page.setContent(`<a class="cta">Purchase</a>`);
    let received: Parameters<AiSuggester>[0] | undefined;
    const stub: AiSuggester = async req => {
        received = req;
        return { selector: "a.cta", confidence: 0.9, reasoning: "Only call-to-action link on the page." };
    };

    const error = await failure(
        healing(page, "Buy button", strategies(page), { timeout: 500, aiSuggester: stub }).resolve());

    expect(error.message).toContain("NOT applied");
    expect(error.message).toContain("a.cta, which matches exactly 1 element");
    expect(received?.html).toContain("Purchase");
    expect(received?.triedStrategies).toHaveLength(2);
    const suggestion = test.info().annotations.find(a => a.type === "ai-heal-suggestion");
    expect(suggestion?.description).toContain("a.cta");
    test.info().annotations.splice(test.info().annotations.indexOf(suggestion!), 1);
});
