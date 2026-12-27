import { test, expect } from '@playwright/test';
import { PageObject } from '../pageObjects/PageObject';

// 1.3 FIXME
test('Mens category has the expected clothing categories', async ({ page }) => {
  await page.goto('https://automationexercise.com/');

  const po = new PageObject(page);

  // This locator should be declared as a locator--not as a string--in the Page Object file
  await page.locator(po.collapse).all();

  //Expect the Tshirts and Jeans category
  const categories = await page.locator(po.menCategories).all();

  await expect(categories.length).toEqual(2);
  let menCategories = [];
  for (let c of categories) {
    menCategories.push((await c.textContent())?.trim().toUpperCase());
  }

  await expect(menCategories).toEqual(["TSHIRTS", "JEANS"]);

  
// I was running out of time and I wanted to start 1.4, but my approach here
// would be to change the locators (in the page object) for these assertions
// so that they used getByRole, getByLabel, or one of those better
// assertions.
//   page.getByRole('link').getByText('Men')

//   for (let c of categories) {
//     await expect(c).toBeVisible();
//   }
});

// 1.4 FIXME
test("A user can successfully add an item to their cart", async () => {
  // My approach
  // 0. Click on the Cart button to ensure that no items are in the cart.
  // 1. Return to the Home page.
  // 2. Select a Category to narrow down the targeted item (in case addditional
  // items are added to the product line).
  // 3. Target the Add to Cart button for the chosen product.
  // 4. Click the Add to Cart button.
  // 5. Click on the Cart button.
  // 6. Validate that the correct item is in the cart.

  // Additional tests might include adding multiple items to the cart and then
  // checking the cart, removing items from the cart, etc.
  
});
