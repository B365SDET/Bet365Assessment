import { test, expect } from '../fixtures';
import { z } from 'zod';
import { meta } from '../support/testMeta';
import { queryTestData } from '../support/data/db';

/**
 * DATA-DRIVEN (database): one test per enabled row of the `cart_cases` table (tests/data/seed.sql,
 * or the SQLite file in TEST_DATA_DB). Expected prices come from the database, not from the page,
 * so a wrong price on the site is caught - unlike TC-UI-02, which compares the cart to the listing.
 */
const CartCase = z.object({
  caseId: z.string().regex(/^TC-UI-\d+$/),
  productName: z.string(),
  category: z.string(),
  price: z.number().int().positive(),
  quantity: z.number().int().min(1),
  notes: z.string().nullable(),
});

const cases = queryTestData(
  `SELECT c.case_id AS caseId, p.name AS productName, p.category, p.price, c.quantity, c.notes
     FROM cart_cases c JOIN products p ON p.id = c.product_id
    WHERE c.enabled = 1
    ORDER BY c.case_id`,
  CartCase,
);

test.describe('Add to cart (data-driven from the test-data database)', () => {
  for (const c of cases) {
    test(`add ${c.quantity} × "${c.productName}" at Rs. ${c.price}`, meta({
      id: c.caseId,
      requirement: null,
      scope: 'additional',
      relatedTo: 'Cart (requirement 1.4; data-driven: SQLite)',
      module: 'Home page → Cart',
      layer: 'ui',
      categories: [c.quantity > 1 ? 'boundary' : 'positive', 'functional', 'data-validation'],
      priority: 'High',
      preconditions: 'Fresh browser session (empty cart); third-party ad hosts are blocked',
      testData: `cart_cases ${c.caseId}: "${c.productName}" (${c.category}), Rs. ${c.price}, quantity ${c.quantity}${c.notes ? ` - ${c.notes}` : ''}`,
      expected: `Listing shows Rs. ${c.price}; cart has one row with price Rs. ${c.price}, quantity ${c.quantity}, total Rs. ${c.price * c.quantity}`,
    }), async ({ homePage, cartPage }) => {
      const product = homePage.product(c.productName);

      await test.step('Listed price matches the database', async () => {
        await homePage.goto();
        expect(await product.price()).toBe(c.price);
      });

      await test.step(`Add the product ${c.quantity} time(s)`, async () => {
        for (let i = 1; i <= c.quantity; i++) {
          const modal = await product.addToCart();
          await expect(modal.title).toHaveText('Added!');
          if (i < c.quantity) await modal.continueShopping();
          else await modal.viewCart();
        }
      });

      await test.step('Cart row matches the database', async () => {
        await expect(cartPage.rows).toHaveCount(1);
        const row = cartPage.row(c.productName);
        await expect(row.price).toHaveText(`Rs. ${c.price}`);
        await expect(row.quantity).toHaveText(String(c.quantity));
        await expect(row.total).toHaveText(`Rs. ${c.price * c.quantity}`);
      });
    });
  }
});
