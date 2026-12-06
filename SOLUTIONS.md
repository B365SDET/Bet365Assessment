# Solutions

## Summary

| Problem | Status | Root cause / change | Test | Commit |
|---|---|---|---|---|
| [1.1](#11--productslist-categories-fixed) | Fixed | Asserted that *every* product is "Saree" instead of comparing the *set* of categories | TC-API-01 | `f5e712f` |
| [1.2](#12--endpoint-status-codes-improved) | Improved | One test per endpoint; checks HTTP status **and** body `responseCode` | TC-API-02..04 | `6a53dfd` |
| [1.3](#13--men-category-e2e-test-fixed-and-made-stable) | Fixed, stable | Accordion never expanded, `toBe` on arrays, CSS upper-casing; flaky because of an ad interstitial | TC-UI-01 | `dc0385a` |
| [1.4](#14--add-to-cart-e2e-test-new) | New | Adds a product and checks the cart contents, not just the confirmation | TC-UI-02 | `ea00b5d` |

Each problem has its own commit, so the changes can be reviewed one at a time (`git log --oneline`). Later commits
add coverage beyond the requirements, a page-object framework and a test report; they are described after the answers.

**Latest full run:** 61 tests (17 API, 20 framework self-tests, 8 UI tests × chromium, firefox and webkit).
59 passed on the first attempt, 1 was flaky (TC-UI-04 on chromium: the site returned HTTP 503 on the first attempt and
it passed on retry) and 1 is a known product defect (TC-API-09, see [Additional coverage](#additional-coverage-beyond-requirementsmd)).

## Running

```shell
npm install
npx playwright install chromium firefox webkit

npm run test                 # everything: API + framework + UI on chromium, firefox and webkit, in parallel
npm run test:api             # API tests only
npm run test:e2e             # UI tests on all three browsers
npm run test:e2e:chromium    # one browser (also :firefox, :webkit)
npm run typecheck            # strict TypeScript check
npx playwright show-report   # Playwright HTML report
```

Every run also writes a test report to `dashboard-report/index.html` (see [Test report](#test-report)).
More scripts: `test:framework`, `test:data-driven`, `test:additional`, `schemas:update` (see `package.json`).

---

## 1.1 — productsList categories (fixed)
**Root cause:** the test asserted that *every* product's category was `"Saree"`. Requirement 1.1 is that the *set* of
categories returned equals `Tops, Tshirts, Dress, Tops & Shirts, Jeans, Saree`.

**Fix:** collect the distinct categories and compare them to the expected list, ignoring order. The match is exact, so a
missing category and an unexpected one both fail the test. The hardcoded product count of 34 was removed: it is not part
of the requirement and breaks whenever the catalogue changes.

## 1.2 — endpoint status codes (improved)
- **One test per endpoint, generated from a data table.** Before, the first failure stopped the test and hid the state of
  the other endpoints; now each endpoint passes or fails on its own, by name.
- **Both the HTTP status and the body's `responseCode` are checked**, in one shared helper. This API returns HTTP 200
  even for errors (an unknown email gives `HTTP 200` with `{"responseCode": 404}`), so checking only one of them can
  miss a failure.
- Query parameters are passed with `params` (URL-encoded) instead of string concatenation. Duplicated URLs and the
  reused `response` / `responseCode1` / `responseCode2` variables are gone.
- The `Accept: application/json` header is now set only in the API spec. It was in the global config, so it was also sent
  with the E2E browser navigations.

## 1.3 — Men category E2E test (fixed and made stable)
**Root causes:**
1. The "Men" accordion was never expanded (`locator(...).all()` performs no action), so the sub-categories were hidden
   and could not be "viewable".
2. `toBe` on an array checks whether both are the same object, so it can never pass; `toEqual`/`toHaveText` compare values.
3. `textContent` returns the DOM text (`Tshirts`), while CSS displays it as `TSHIRTS`.

**Flakiness found by running the test repeatedly (`--repeat-each`):** after those fixes the test passed only 6 of 10
runs. Google's full-page "vignette" interstitial ad was catching the click (the URL changed to `#google_vignette`).
Ad hosts are now blocked at the network level in a shared fixture ([tests/fixtures.ts](./tests/fixtures.ts)):
20 of 20 runs passed, with no sleeps and no extra retries.

**Other improvements:** a `HomePage` page object with a `categories.expand()` action that waits for the open animation
to finish; assertions that retry until the page is ready (`toHaveText`, `toBeVisible`) instead of reading elements once
with `.all()`; navigation relative to `baseURL`.

## 1.4 — Add to cart E2E test (new)
Adds "Blue Top" from the home page and checks the **result**, not just the click:
- the confirmation modal shows "Added!" and the success message;
- the cart has **exactly one** row, with the right product name, the **price shown on the listing** (read during the
  test, not hardcoded), quantity `1` and a matching total;
- the item is still there after the cart page is reloaded.

Each test runs in a fresh browser context, so the cart always starts empty and tests can run in parallel without
affecting each other. Steps are grouped with `test.step` so the report reads like the scenario.

---

## Additional coverage (beyond REQUIREMENTS.md)
The tests for 1.1–1.4 are all happy-path checks. These add negative, boundary, edge-case and security checks. They are
tagged `@additional`, have no requirement ID, and are listed separately in the report so they are never mistaken for the
required tests. Every expected value was first checked against the live site.

| Test | Type | Scenario | Expected / observed |
|---|---|---|---|
| TC-API-05 | negative | `POST /api/productsList` (unsupported method) | `responseCode 405`, "This request method is not supported." |
| TC-API-06 | negative | `PUT /api/brandsList` | `responseCode 405` |
| TC-API-07 | negative | `getUserDetailByEmail` without `email` | `responseCode 400`, "email parameter is missing" |
| TC-API-08 | negative | Unknown (random, `.invalid`) email | `responseCode 404`, "Account not found", no `user` |
| **TC-API-09** | boundary · security | `getUserDetailByEmail?email=` (empty value) | ⚠️ **Known defect:** returns `200` with a stored user's personal details |
| TC-API-10 | positive (control) | `searchProduct` "jeans" | Results are not empty; each name or category contains the term |
| TC-API-11 | edge | `searchProduct` with a random term | `200`, `products: []` |
| TC-API-12 | security | `searchProduct` with `' OR 1=1 --` | Treated as plain text: `200`, `products: []` |
| TC-API-13..17 | data-driven | Search terms from [tests/data/testData.xlsx](./tests/data/testData.xlsx) | One test per spreadsheet row |
| TC-UI-03 | boundary | Add the same product twice | One row, quantity `2`, total = 2 × listed price |
| TC-UI-04 | edge | Cart in a new session | "Cart is empty!" and no rows |
| TC-UI-05 | edge | Remove the only product | Row disappears, empty-cart message, still empty after reload |
| TC-UI-06..08 | data-driven | Products and expected prices from [tests/data/seed.sql](./tests/data/seed.sql) (SQLite) | Cart shows the price stored in the database |

- **Known defect (TC-API-09):** the test asserts the *correct* behaviour (no user returned) and is marked as an expected
  failure with severity High (`knownDefect()`, which wraps `test.fail()`). The suite stays green while the defect exists;
  once it is fixed, the test passes unexpectedly and **fails the run**, so the marker can't be forgotten. The expected
  behaviour for an empty email isn't documented, so it should be confirmed with the product owner.
- **Error contract:** the API returns errors in the JSON body while still sending HTTP 200. The negative tests assert the
  body; the HTTP status is saved in each test's evidence.
- **Control test (TC-API-10):** proves search really filters. Without it, the "empty result" checks in TC-API-11/12
  would also pass if search returned nothing for every input.
- **Test data isolation:** random values (UUID-based email and search term), so data on the shared site can't break the tests.

## Reliability work
Running the suite many times in a row (`--repeat-each`) found two problems, each diagnosed from the Playwright trace:

1. **Race when removing an item (test-side, fixed).** The trace showed no `delete_cart` request after the click. The site
   attaches the remove handler in `cart.js`, the last script on the page, so a click before that script runs is ignored.
   `CartRow.remove()` now waits for the page `load` event and for the `delete_cart` response.
2. **Intermittent HTTP 503 from the public site (environment).** Traces showed `GET /view_cart → 503` and
   `GET /add_to_cart/1 → 503`. These are server failures, not test or product defects:
   - the shared fixture records every 5xx from the site during a UI test; if that attempt fails, the test is labelled as an
     **environment issue** with the exact requests (checked with a simulated 503);
   - one retry is configured. It can't hide anything: a test that only passes on retry is reported as **flaky**, with the
     failed attempt's evidence.

## Validation
- Latest full run: 61 tests, 59 passed first time, 1 flaky (site 503, environment), 1 known defect. Typecheck passes.
- Framework self-tests: 60/60 over `--repeat-each=3` with retries off.
- With retries off and `--repeat-each=2` on the full suite, the only failures were the site's 503 "queue full" page,
  confirmed from the page snapshots.
- Every new or fixed assertion was checked to **fail** with a wrong expected value (e.g. 405→404, total ×2→×3), and the
  known-defect test was forced to pass to confirm it then fails the run.
- Locator healing and schema drift were checked on real tests by breaking a locator and renaming a schema field
  (both reverted): the heal and a "possible rename" finding appeared in the report.

---

## Framework

```
tests/
  fixtures.ts         page-object fixtures, ad blocking, 5xx labelling
  pages/              page objects: HomePage, CartPage, built from components/
  support/            API client, locator healing, schema drift, data sources, test metadata, knownDefect
  api/  e2e/          specs (+ api/schemas/: committed response-shape baselines)
  framework/          self-tests of the framework (TC-FW-01..20, offline)
  data/               testData.xlsx, seed.sql
  plan/testPlan.ts    test plan shown in the report
reporters/dashboard/  custom Playwright reporter for the test report
```

- **Page objects.** Specs contain no selectors and never construct page objects: `homePage` and `cartPage` are injected
  by fixtures, e.g. `homePage.product('Blue Top').addToCart()` returns a `CartModal`. Page objects expose `Locator`s,
  so specs keep Playwright's auto-retrying assertions, and actions handle their own waiting.
- **Projects and parallel runs.** `api` and `framework` run once; `chromium`, `firefox` and `webkit` run the UI tests.
  Fully parallel, one worker per CPU locally and 2 on CI. Every test has its own browser context.
- **Locator healing.** Fragile lookups list several locators that use different signals (CSS, ARIA role, text). The
  first one that matches is used, and any fallback use is reported so the page object gets fixed. If all of them fail,
  the test fails. An optional mode (`AI_HEALING=on`, needs Anthropic credentials, off by default because it sends
  sanitised page HTML to the API) asks Claude for a selector and only *reports* it; it never makes a test pass. That
  live call has not been exercised here (no credentials); it is covered with a stub.
- **API client.** Retries transient failures (5xx, 429, connection errors) with backoff, for idempotent requests only;
  every retry is reported. Responses are compared with committed schema baselines and added, removed, retyped or
  renamed fields are reported (`SCHEMA_DRIFT=fail` turns that into a failure). Personal data is masked in evidence.
- **Data-driven tests.** Excel rows and SQLite rows are validated with zod, so a bad row fails with its sheet and row
  number. `TEST_DATA_DB` can point the UI cases at another SQLite file.
- **Evidence.** Screenshot and video for every UI test, trace for failures; API tests attach the request and response.

## Test report
`dashboard-report/index.html` is built by a custom reporter from the real results of the run, and is self-contained
(screenshots, videos and traces are copied in, so the folder can be zipped and shared).

- **Two verdicts.** *Execution status* says whether the run executed completely and cleanly (PASS / FAIL / PARTIAL /
  INCOMPLETE / BLOCKED). *Release readiness* says whether the product is fit to release (READY / READY WITH RISKS /
  NOT READY). A high pass rate never hides a Critical/High failure or defect, or a requirement without passing coverage.
  The rules are shown in the report and unit-tested (TC-FW-15..20). The current run reads **PARTIAL / NOT READY**
  because of the open High-severity defect TC-API-09.
- **Sections:** test plan, test sets, KPIs, charts, trends from earlier runs, defects & risks, insights, requirement
  traceability, cross-browser matrix, every test with its evidence, environment. Long reference tables start collapsed.
- **Run history** is kept locally in `test-history/` (git-ignored, last 30 runs) for trends and flaky rates.
  `DASHBOARD_HISTORY=off` leaves a run out.

## Assumptions and limitations
- Tests run against a shared public practice site, so results depend on its availability and data. It intermittently
  returns HTTP 503; one retry plus clear labelling handles that, but only a dedicated test environment removes it.
- TC-API-04 relies on an account for `test@test.com` existing on that site. A stronger version would create and delete
  its own user (`createAccount` / `deleteAccount` endpoints).
- Ads are blocked on purpose: they are not part of the application under test.
- Running three browsers in parallel adds load to the shared site and makes its 503s more likely.

## Possible next steps
- Raise the empty-email finding (TC-API-09) with the product owner and agree the expected behaviour.
- More cart scenarios: several different products, a custom quantity from the product details page.
- Run the suite in CI (e.g. GitHub Actions) and publish both reports as build artifacts.
