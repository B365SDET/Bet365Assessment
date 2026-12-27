# Assessment summary

## What I changed

- **1.1 — Product categories.** I replaced the fixed product count and the check that every product was a Saree with a check that all six required categories appear in the response.
- **1.2 — API status checks.** I split the three GET requests into independent, parameterized tests. Each checks that both the HTTP status and the JSON `responseCode` are 200.
- **1.3 — Men's categories.** I updated the test to expand the Men section and use Playwright's retrying visibility assertions for the TShirts and Jeans links. I also blocked an ad script that intermittently interfered with clicks.
- **1.4 — Shopping cart.** I used the HomePage and CartPage page objects to add the first product, open the cart and verify that the same product appears with a quantity of one.

## Test results

**All 6 tests passed in 2.4 seconds** on the Playwright Chromium project.

| Suite | Passed | Failed | Flaky | Skipped |
| --- | ---: | ---: | ---: | ---: |
| API | 4 | 0 | 0 | 0 |
| E2E | 2 | 0 | 0 | 0 |

![Playwright Chromium report showing four API tests and two E2E tests passing in 2.4 seconds](docs/playwright-results.png)

Run the suite with `npm test` and open the HTML report with `npx playwright show-report`.
