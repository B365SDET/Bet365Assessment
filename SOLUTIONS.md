# Solutions

Each problem from [ASSESSMENT.md](./ASSESSMENT.md) has its own commit on this branch, so the
changes can be reviewed one at a time (`git log --oneline`).

## Running

```shell
npm install
npx playwright install chromium

npm run test          # all tests
npm run test:api      # API tests only
npm run test:e2e      # E2E tests only
npm run typecheck     # strict TypeScript check
npx playwright show-report   # open the HTML report (trace + screenshot kept for failures)
```

`BASE_URL` can be set to point the E2E tests at another environment (defaults to `https://automationexercise.com`).

## 1.1 — productsList categories (fixed)
**Root cause:** the test asserted that *every* product's category was `"Saree"`. Requirement 1.1 is
that the *set* of categories returned equals `Tops, Tshirts, Dress, Tops & Shirts, Jeans, Saree`.

**Fix:** collect the distinct categories and compare them order-independently to the expected list
(exact match, so both missing and unexpected categories fail the test). Removed the hardcoded
product count of 34: it is not part of the requirement and breaks whenever the catalogue changes.

## 1.2 — endpoint status codes (improved)
- **One test per endpoint, generated from a data table.** Previously the first failure stopped the test and hid
  the state of the remaining endpoints; now each endpoint reports separately and by name.
- **The HTTP status and the body's `responseCode` are both checked** by a shared helper. This API returns
  HTTP 200 even for errors, e.g. an unknown email gives `HTTP 200` with `{"responseCode": 404}`,
  so checking only one level can miss a failure.
- Query parameters are passed via `params` (URL-encoded) rather than string concatenation;
  removed duplicated URLs and the reused `response` / `responseCode1` / `responseCode2` variables.
- The `Accept: application/json` header is scoped to the API spec (it was global config and was also being
  sent with E2E browser navigations).

## 1.3 — Men category E2E test (fixed and made stable)
**Root causes:**
1. The "Men" accordion was never expanded (`locator(...).all()` performs no action), so the
   sub-categories were hidden and could not be "viewable".
2. `toBe` on an array compares whether they are the same object, so it can never pass.
3. `textContent` returns the DOM text (`Tshirts`) while CSS displays it as `TSHIRTS`.

**Flakiness found by running the test repeatedly (`--repeat-each`):** after the above fixes the test passed only 6 of 10 runs. The cause
was Google's full-page "vignette" interstitial ad intercepting the click (the URL changed to `#google_vignette`).
Third-party ad hosts are now blocked at the network layer in a shared fixture
([tests/fixtures.ts](./tests/fixtures.ts)), giving 20 of 20 passing runs, instead of masking the problem with retries or sleeps.

**Improvements:** a `HomePage` page object that returns `Locator`s rather than raw selector strings; an
`expandCategory()` action that waits for the collapse animation to finish; assertions that retry until the page is ready
(`toHaveText`, `toBeVisible`) instead of snapshotting elements with `.all()`; relative navigation via `baseURL`.

## 1.4 — Add to cart E2E test (new)
Adds "Blue Top" from the home page and checks the **outcome**, not just the action:
- the confirmation modal shows "Added!" and the success message;
- the cart contains **exactly one** row, with the right product name, the **same price shown on the
  listing** (read at runtime, not hardcoded), quantity `1`, and a matching total;
- the item is still there after reloading the cart page.

Each test runs in a fresh browser context, so the cart always starts empty and the tests stay independent and
safe to run in parallel. Steps are grouped with `test.step` for a readable report.

## Validation
- Full suite: 6/6 passing on Chromium.
- 1.3 and 1.4 were run 20× and 15× respectively (`--repeat-each`) with no failures.
- Each fixed or new assertion was checked to **fail** when given a wrong expected value, so it cannot pass regardless of the result.

## Assumptions and known limitations
- Tests run against a shared public practice site, so results depend on its availability and data.
- `getUserDetailByEmail` relies on an account for `test@test.com` existing on that shared site. A stronger
  version would create its own user in `beforeAll` and delete it in `afterAll`, using the site's `createAccount` and `deleteAccount` endpoints.
- Blocking ads means the tests do not cover how the site behaves with ads, which is intentional, since they
  are not part of the application under test.
- Only Chromium is exercised, matching the provided npm scripts.

## Possible next steps
- Validate the structure of the API responses (schema validation).
- More cart scenarios: adding the same product twice (quantity 2), adding several products, removing an item.
- Run the suite in CI (e.g. GitHub Actions) and publish the HTML report as a build artifact.
