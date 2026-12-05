import { test as base, expect } from "@playwright/test";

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

export const test = base.extend({
    context: async ({ context }, use) => {
        await context.route(AD_HOSTS, route => route.abort());
        await use(context);
    },
});

export { expect };
