import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Page } from "@playwright/test";
import { z } from "zod";

/**
 * AI locator SUGGESTIONS for the self-healing layer (tests/support/selfHealing.ts).
 *
 * Only called when every deterministic strategy for an element has failed. The suggestion is
 * validated against the live page and REPORTED for a human to review and copy into the page
 * object. It is never used to make a test pass: a test that cannot find its element still fails.
 *
 * Opt-in: AI_HEALING=on plus Anthropic credentials (`ant auth login`, or ANTHROPIC_API_KEY).
 * Off by default because it sends the page's HTML to an external API and costs money.
 */

export const isAiHealingEnabled = () => process.env.AI_HEALING === "on";

const MODEL = "claude-opus-5-5";
/** Upper bound on the HTML sent, to keep the request small; the prompt tells the model when it was cut. */
const MAX_HTML_CHARS = 120_000;

const SuggestionSchema = z.object({
    selector: z.string().describe("A Playwright selector usable with page.locator(): CSS, or text=/role= engine syntax"),
    confidence: z.number().describe("0 to 1"),
    reasoning: z.string().describe("One or two sentences on why this element is the intended one"),
});

export type LocatorSuggestion = z.infer<typeof SuggestionSchema>;

export interface SuggestionRequest {
    /** Human description of the element, e.g. 'Category sidebar toggle "Men"'. */
    description: string;
    /** Strategies that were tried and found nothing. */
    triedStrategies: string[];
    pageUrl: string;
    html: string;
}

/** Signature of a suggester, so tests can inject a stub instead of calling the API. */
export type AiSuggester = (request: SuggestionRequest) => Promise<LocatorSuggestion | null>;

/** Page HTML with scripts, styles and other noise removed, so the model sees structure and text. */
export async function captureSanitisedHtml(page: Page): Promise<string> {
    return page.evaluate(() => {
        const clone = document.body.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("script, style, noscript, iframe, svg, link, meta").forEach(el => el.remove());
        return clone.outerHTML.replace(/\s{2,}/g, " ");
    });
}

export const claudeSuggester: AiSuggester = async ({ description, triedStrategies, pageUrl, html }) => {
    const truncated = html.length > MAX_HTML_CHARS;
    const pageHtml = truncated ? html.slice(0, MAX_HTML_CHARS) : html;

    const client = new Anthropic();
    const response = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(SuggestionSchema) },
        system:
            "You help maintain UI test automation. A page object's locators for an element no longer match. " +
            "Find the element in the provided HTML that best matches the description and return ONE robust " +
            "Playwright selector for it, preferring stable attributes (id, data-*, name, href) over position or styling classes. " +
            "If no element plausibly matches, return an empty selector and confidence 0.",
        messages: [{
            role: "user",
            content:
                `Element: ${description}\n` +
                `Page URL: ${pageUrl}\n` +
                `Strategies that found nothing:\n${triedStrategies.map(s => `- ${s}`).join("\n")}\n\n` +
                `Page HTML (scripts/styles removed${truncated ? `; TRUNCATED to the first ${MAX_HTML_CHARS} of ${html.length} characters` : ""}):\n` +
                pageHtml,
        }],
    });

    if (response.stop_reason === "refusal") return null;
    const suggestion = response.parsed_output;
    return suggestion && suggestion.selector.trim() ? suggestion : null;
};
