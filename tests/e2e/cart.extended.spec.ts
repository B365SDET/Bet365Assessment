import { test, expect } from '../fixtures';
import { parsePrice } from '../support/price';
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
}), async ({ homePage, cartPage }) => {
  let unitPrice = 0;

  await test.step('Add the same product to the cart twice', async () => {
    await homePage.goto();
    unitPrice = await homePage.product(PRODUCT).price();
    await (await homePage.product(PRODUCT).addToCart()).continueShopping();
    await homePage.product(PRODUCT).addToCart();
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
}), async ({ cartPage }) => {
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
}), async ({ homePage, cartPage }) => {
  await test.step('Add one product and open the cart', async () => {
    await homePage.goto();
    await (await homePage.product(PRODUCT).addToCart()).viewCart();
    await expect(cartPage.row(PRODUCT).root).toHaveCount(1);
  });

  await test.step('Remove it: row disappears and the empty-cart message is shown', async () => {
    await cartPage.row(PRODUCT).remove();
    await expect(cartPage.rows).toHaveCount(0);
    await expect(cartPage.emptyCartMessage).toBeVisible();
  });

  await test.step('Removal persists after reloading the cart', async () => {
    await cartPage.goto();
    await expect(cartPage.emptyCartMessage).toBeVisible();
  });
});
