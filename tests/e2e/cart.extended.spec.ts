import { test, expect } from '../fixtures';
import { HomePage } from '../pageObjects/HomePage';
import { CartPage, parsePrice } from '../pageObjects/CartPage';
import { meta } from '../support/testMeta';

/**
 * ADDITIONAL COVERAGE (beyond REQUIREMENTS.md) around requirement 1.4 (add to cart):
 * boundary (quantity 1 -> 2), empty-state and removal scenarios.
 * Each test runs in a fresh browser context, so every test starts with an empty cart.
 */

const PRODUCT = 'Blue Top';
const additional = { scope: 'additional', requirement: null, layer: 'ui', relatedTo: 'Cart (requirement 1.4)' } as const;

test('adding the same product twice increments quantity and total', meta({
  ...additional,
  id: 'TC-UI-03',
  module: 'Home page → Cart',
  categories: ['boundary', 'functional'],
  priority: 'High',
  preconditions: 'Fresh browser session (empty cart); third-party ad hosts are blocked',
  testData: `Product: "${PRODUCT}", added twice from the home page`,
  expected: 'Cart has ONE row for the product (not two) with quantity 2 and total = 2 × listed price',
}), async ({ page }) => {
  const homePage = new HomePage(page);
  const cartPage = new CartPage(page);
  let unitPrice = 0;

  await test.step('Add the same product to the cart twice', async () => {
    await homePage.goto();
    unitPrice = parsePrice(await homePage.productCardPrice(PRODUCT));
    await (await homePage.addProductToCart(PRODUCT)).continueShopping();
    await homePage.addProductToCart(PRODUCT);
  });

  await test.step('Cart shows one row with quantity 2 and doubled total', async () => {
    await cartPage.goto();
    await expect(cartPage.rows).toHaveCount(1);
    const item = cartPage.row(PRODUCT);
    await expect(item.quantity).toHaveText('2');
    expect(parsePrice(await item.price.innerText())).toBe(unitPrice);
    expect(parsePrice(await item.total.innerText())).toBe(unitPrice * 2);
  });
});

test('a new session starts with an empty cart', meta({
  ...additional,
  id: 'TC-UI-04',
  module: 'Cart',
  categories: ['edge', 'functional'],
  priority: 'Medium',
  preconditions: 'Fresh browser session with nothing added',
  testData: 'None',
  expected: 'Cart page shows "Cart is empty!" and no product rows',
}), async ({ page }) => {
  const cartPage = new CartPage(page);
  await cartPage.goto();
  await expect(cartPage.emptyCartMessage).toBeVisible();
  await expect(cartPage.emptyCartMessage).toContainText('Cart is empty!');
  await expect(cartPage.rows).toHaveCount(0);
});

test('removing the only product empties the cart', meta({
  ...additional,
  id: 'TC-UI-05',
  module: 'Cart',
  categories: ['edge', 'functional'],
  priority: 'Medium',
  preconditions: 'Fresh browser session; third-party ad hosts are blocked',
  testData: `Product: "${PRODUCT}"`,
  expected: 'After removing the only product its row disappears and "Cart is empty!" is shown',
}), async ({ page }) => {
  const homePage = new HomePage(page);
  const cartPage = new CartPage(page);

  await test.step('Add one product and open the cart', async () => {
    await homePage.goto();
    await (await homePage.addProductToCart(PRODUCT)).viewCart();
    await expect(cartPage.row(PRODUCT).root).toHaveCount(1);
  });

  await test.step('Remove it: row disappears and the empty-cart message is shown', async () => {
    await cartPage.removeProduct(PRODUCT);
    await expect(cartPage.rows).toHaveCount(0);
    await expect(cartPage.emptyCartMessage).toBeVisible();
  });

  await test.step('Removal persists after reloading the cart', async () => {
    await cartPage.goto();
    await expect(cartPage.emptyCartMessage).toBeVisible();
  });
});
