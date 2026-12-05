import { test, expect } from '../fixtures';
import { HomePage } from '../pageObjects/HomePage';

// 1.3 FIXED
// Root causes:
//  1. The "Men" panel was never expanded (`locator(...).all()` performs no action), so its
//     sub-categories were hidden and could never be "viewable".
//  2. `toBe` on an array compares references, so it can never pass; `toEqual` was needed.
//  3. `textContent` returns the raw DOM text ("Tshirts"), while CSS text-transform renders
//     it as "TSHIRTS", so the expected values could never match.
//  4. (Flakiness, found by running with --repeat-each) A Google "vignette" interstitial ad
//     intermittently swallowed the click on "Men". Fixed by blocking ad hosts in a shared
//     fixture (tests/fixtures.ts) rather than adding retries or sleeps.
// Stability improvements:
//  - Web-first assertions (`toHaveCount`, `toHaveText`, `toBeVisible`) auto-retry, instead of
//    snapshotting elements with `.all()` and asserting on stale values.
//  - expandCategory() waits for the collapse animation to finish before asserting.
//  - Selectors live in a page object exposing Locators, with relative navigation via baseURL.
test('Mens category has the expected clothing categories', async ({ page }) => {
  const homePage = new HomePage(page);
  await homePage.goto();

  await homePage.expandCategory('Men');

  const menSubCategories = homePage.subCategoryLinks('Men');
  // Exact, ordered match on the rendered text the user sees; case-insensitive because the
  // site renders labels in upper case via CSS while the requirement lists "TShirts".
  await expect(menSubCategories).toHaveText(['TShirts', 'Jeans'], { ignoreCase: true, useInnerText: true });
  for (const subCategory of await menSubCategories.all()) {
    await expect(subCategory).toBeVisible();
  }
});

// 1.4 FIXME
test.skip("A user can successfully add an item to their cart", async () => {

})
