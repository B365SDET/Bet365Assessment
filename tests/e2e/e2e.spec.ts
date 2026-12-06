import { test, expect, type Page } from '@playwright/test';
import { e2eUrls } from '../utilities/e2eUrls';
import { ACTION_TIMEOUT, LONG_TIMEOUT, SHORT_TIMEOUT } from '../utilities/timeouts';

// Keep locators outside tests for reuse.
const menPanel = (page: Page) => page.locator('#Men');
const menToggle = (page: Page) => page.locator("#accordian a[href='#Men']");
const menCategories = (page: Page) => menPanel(page).locator('li');
const menCategory = (page: Page, name: string) => menPanel(page).getByText(name, { exact: true });
const viewProductLink = (page: Page, productName: string) => page.locator('.product-image-wrapper').filter({ has: page.getByText(productName, { exact: true }) }).getByRole('link', { name: /View Product/ });
const productHeading = (page: Page, productName: string) => page.getByRole('heading', { name: productName, exact: true });
const addToCartButton = (page: Page) => page.getByRole('button', { name: /Add to cart/i });
const viewCartLink = (page: Page) => page.getByRole('link', { name: 'View Cart', exact: true });
const cartRow = (page: Page, productName: string) => page.getByRole('row').filter({ has: page.getByRole('link', { name: productName, exact: true }) });

// 1.3 FIXME : Fixed
// Open the Men panel and verify both required category links are visible.
test('Mens category has the expected clothing categories', async ({ page }) => {
  await page.goto(e2eUrls.home);
  const panel = menPanel(page);
  const toggle = menToggle(page);
  await expect(async () => {
    if (!(await panel.isVisible())) await toggle.click({ timeout: ACTION_TIMEOUT });
    await expect(panel).toBeVisible({ timeout: SHORT_TIMEOUT });
  }).toPass({ timeout: LONG_TIMEOUT });
  await expect(menCategories(page)).toHaveCount(2);
  await expect(menCategory(page, 'Tshirts')).toBeVisible();
  await expect(menCategory(page, 'Jeans')).toBeVisible();
});

// 1.4 FIXME : Fixed
// Add a product and verify the same product appears in the cart.
test('A user can successfully add an item to their cart', async ({ page }) => {
  const productName = 'Blue Top';
  await page.goto(e2eUrls.home);
  const productUrl = await viewProductLink(page, productName).evaluate((link: HTMLAnchorElement) => link.href);
  await page.goto(productUrl);
  await expect(productHeading(page, productName)).toBeVisible();
  await addToCartButton(page).click();
  await viewCartLink(page).click();
  await expect(cartRow(page, productName)).toBeVisible();
});
