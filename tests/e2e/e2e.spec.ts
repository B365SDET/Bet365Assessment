import { test, expect } from '../fixtures';
import { HomePage } from '../pageObjects/HomePage';
import { CartPage } from '../pageObjects/CartPage';
import { meta } from '../support/testMeta';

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
test('Mens category has the expected clothing categories', meta({
  id: 'TC-UI-01',
  requirement: '1.3',
  module: 'Home page › Category sidebar',
  layer: 'ui',
  categories: ['positive', 'functional'],
  priority: 'Medium',
  preconditions: 'Site is reachable; third-party ad hosts are blocked (tests/fixtures.ts)',
  testData: 'Category: Men',
  expected: 'After expanding "Men", exactly the sub-categories TShirts and Jeans are listed, in that order, and are visible',
}), async ({ page }) => {
  const homePage = new HomePage(page);

  await test.step('Open the home page', async () => {
    await homePage.goto();
  });

  await test.step('Expand the Men category', async () => {
    await homePage.expandCategory('Men');
  });

  await test.step('Men sub-categories are TShirts and Jeans, and visible', async () => {
    const menSubCategories = homePage.subCategoryLinks('Men');
    // Exact, ordered match on the rendered text the user sees; case-insensitive because the
    // site renders labels in upper case via CSS while the requirement lists "TShirts".
    await expect(menSubCategories).toHaveText(['TShirts', 'Jeans'], { ignoreCase: true, useInnerText: true });
    for (const subCategory of await menSubCategories.all()) {
      await expect(subCategory).toBeVisible();
    }
  });
});

// 1.4 IMPLEMENTED
// Verifies the outcome, not just the action: the product must actually be in the cart with
// the correct name, price and quantity - a confirmation modal alone is not proof.
// Each test gets a fresh browser context (new session), so the cart starts empty and the
// test is independent of other tests and safe to run in parallel.
test('A user can successfully add an item to their cart', meta({
  id: 'TC-UI-02',
  requirement: '1.4',
  module: 'Home page → Cart',
  layer: 'ui',
  categories: ['positive', 'functional', 'integration'],
  priority: 'Critical',
  preconditions: 'Site is reachable; fresh browser session (empty cart); third-party ad hosts are blocked',
  testData: 'Product: "Blue Top" (price read from the product listing at runtime)',
  expected: 'Confirmation modal shows "Added!"; cart has exactly 1 row with the product name, the listed price, quantity 1 and a matching total; item persists after reloading the cart',
}), async ({ page }) => {
  const productName = 'Blue Top';
  const homePage = new HomePage(page);
  const cartPage = new CartPage(page);
  let listedPrice = '';

  await test.step('Add the product to the cart from the home page', async () => {
    await homePage.goto();
    listedPrice = await homePage.productCardPrice(productName);
    expect(listedPrice).toMatch(/^Rs\. \d+$/);

    const modal = await homePage.addProductToCart(productName);
    await expect(modal.title).toHaveText('Added!');
    await expect(modal.message).toHaveText('Your product has been added to cart.');

    await modal.viewCart();
    await expect(page).toHaveURL(/\/view_cart$/);
  });

  await test.step('Cart contains exactly that product, once, at the listed price', async () => {
    await expect(cartPage.rows).toHaveCount(1);

    const cartItem = cartPage.row(productName);
    await expect(cartItem.name).toHaveText(productName);
    await expect(cartItem.price).toHaveText(listedPrice);
    await expect(cartItem.quantity).toHaveText('1');
    await expect(cartItem.total).toHaveText(listedPrice);
  });

  await test.step('Cart contents persist when the cart page is reloaded', async () => {
    await cartPage.goto();
    await expect(cartPage.row(productName).root).toHaveCount(1);
  });
});
