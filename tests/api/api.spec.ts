import { test, expect } from "@playwright/test";
// Keep API URLs and response checks in separate utility files so tests can reuse them.
import { expectResponseCode200 } from "../utilities/apiAssertions";
import { apiUrls } from "../utilities/apiUrls";

// 1.1 FIXME : Fixed
// The old loop failed on any category other than Saree. Now all six required categories must appear.
test("Products list includes all required categories", async ({ request }) => {
    const response = await request.get(apiUrls.productsList);
    const { responseCode, products } = await response.json();
    expect(responseCode).toBe(200);
    expect(products.length).toEqual(34);
    const categories = products.map((product: { category: { category: string } }) =>
        product.category.category
    );
    expect(categories).toEqual(expect.arrayContaining([
        "Tops", "Tshirts", "Dress", "Tops & Shirts", "Jeans", "Saree",
    ]));
});

// 1.2 FIXME
// Each API check runs independently, so the others still run if one fails.
test.describe("Catalog browsing and customer lookup", () => {
    test("List products returns response code 200", async ({ request }) => {
        await expectResponseCode200(request, apiUrls.productsList);
    });

    test("List brands returns response code 200", async ({ request }) => {
        await expectResponseCode200(request, apiUrls.brandsList);
    });

    test("Look up a user by email returns response code 200", async ({ request }) => {
        await expectResponseCode200(request, apiUrls.getUserDetailByEmail);
    });
});

