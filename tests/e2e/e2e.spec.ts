import { test, expect } from '@playwright/test';
import { PageObject } from '../pageObjects/PageObject';

// 1.3 FIXME
test('Mens category has the expected clothing categories', async ({ page }) => {
  await page.goto('https://automationexercise.com/');

  const po = new PageObject(page);

  // Click the "Men" toggle – collapse matches all toggles, so combine with men's id
  await page.locator(`${po.collapse}[href="${po.men}"]`).click();

  const categories = page.locator(po.menCategories);

  await expect(categories.first()).toBeVisible();
  await expect(categories).toHaveCount(2);

  // Extract text from the <li>'s (which contains the <a> text) and normalize
  const rawTexts = await categories.allTextContents();
  const menCategories = rawTexts.map(t => t.trim().toUpperCase());

  await expect(menCategories).toEqual(['TSHIRTS', 'JEANS']);

  // Visibility check on each <li>
  for (const c of await categories.all()) {
    await expect(c).toBeVisible();
  }
});


// 1.4 FIXME
test.skip("A user can successfully add an item to their cart", async () => {
  
})
