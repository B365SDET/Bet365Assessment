import { test as base, expect } from "@playwright/test";
import { HomePage } from "./pages/HomePage";
import { CartPage } from "./pages/CartPage";

/**
 * Shared UI test fixtures:
 *  - page objects injected per test (`homePage`, `cartPage`), so specs never construct them;
 *  - third-party ad blocking;
 *  - environment-failure classification for HTTP 5xx from the application.
 */

/**
 * Third-party ad / consent hosts used by automationexercise.com.
 *
 * Why: Google's full-page "vignette" interstitial ad intermittently intercepts clicks
 * (the URL changes to `#google_vignette` and the intended click never reaches the page).
 * This was the root cause of flaky UI tests. Blocking these hosts at the network layer
 * removes the non-deterministic third-party content instead of papering over it with
 * retries or sleeps. None of these hosts are part of the application under test.
 */
const AD_HOSTS =
    /googlesyndication\.com|doubleclick\.net|googletagservices\.com|googleadservices\.com|adservice\.google\.|fundingchoicesmessages\.google\.com/;

/** Host of the application under test; server errors from other hosts are not ours to report. */
const APP_HOST = "automationexercise.com";

type PageObjects = {
    homePage: HomePage;
    cartPage: CartPage;
};

export const test = base.extend<PageObjects>({
    context: async ({ context }, use, testInfo) => {
        await context.route(AD_HOSTS, route => route.abort());

        // Environment-failure classification: the public practice site intermittently returns
        // HTTP 5xx (observed: 503 on /view_cart and /add_to_cart). Record every 5xx from the app
        // during the test; if the test then fails, annotate it so the failure is triaged as a likely
        // environment issue (with the exact requests) rather than mistaken for a product or test defect.
        const serverErrors: string[] = [];
        context.on("response", response => {
            if (response.status() >= 500 && new URL(response.url()).hostname.endsWith(APP_HOST)) {
                serverErrors.push(`${response.request().method()} ${new URL(response.url()).pathname} → ${response.status()}`);
            }
        });

        await use(context);

        if (serverErrors.length && testInfo.status !== testInfo.expectedStatus) {
            testInfo.annotations.push({
                type: "environment-issue",
                description: `Server error(s) from the application during this attempt: ${serverErrors.join(", ")}`,
            });
        }
    },

    homePage: async ({ page }, use) => {
        await use(new HomePage(page));
    },

    cartPage: async ({ page }, use) => {
        await use(new CartPage(page));
    },
});

export { expect };
