import { test, expect } from '@playwright/test';
import { HomePage } from '../pageObjects/HomePage';
import { CartPage } from '../pageObjects/CartPage';

test.describe('Automation Exercise - E2E tests', () => {
  test.beforeEach(async ({ page }) => {
    // Prevent third-party advertisements from intercepting user interactions.
    await page.route(
      'https://pagead2.googlesyndication.com/**',
      route => route.abort()
    );
  });

  // 1.3 FIXED
  test('Men category displays following products: TShirts and Jeans', async ({ page }) => {
    const homePage = new HomePage(page);

    await test.step('Given the user is on the homepage', async () => {
      await homePage.goto();
    });

    await test.step('When the user expands the Men category', async () => {
      await homePage.expandMenCategory();
    });

    await test.step('Then TShirts and Jeans are visible', async () => {
      await expect(homePage.menCategory(/^tshirts$/i)).toBeVisible();
      await expect(homePage.menCategory(/^jeans$/i)).toBeVisible();
    });
  });

  // 1.4 FIXED
  test('A user can successfully add an item to their cart', async ({ page }) => {
    const homePage = new HomePage(page);
    const cartPage = new CartPage(page);

    await test.step('Given the user is on the homepage', async () => {
      await homePage.goto();
    });

    const productName = await test.step('When the user adds a product to the cart', async () => {
      const name = await homePage.addFirstProductToCart();
      await expect(homePage.cartModal).toBeVisible();
      return name;
    });

    await test.step('And the user opens the cart', async () => {
      await homePage.viewCart();
    });

    await test.step(`Then the cart contains one ${productName}`, async () => {
      await expect(cartPage.productRow(productName)).toBeVisible();
      await expect(cartPage.productQuantity(productName)).toHaveText('1');
    });
  });
});
