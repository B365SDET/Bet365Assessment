import { test, expect } from "@playwright/test";

// 1.1 FIXED
// Root cause: the test asserted that EVERY product's category was "Saree", but the
// requirement is that the SET of categories across all products matches the expected list.
// The hardcoded product count (34) was also removed: it is not part of the requirement
// and breaks whenever the catalogue changes.
test("productsList returns the expected product categories", async ({ request }) => {
    const expectedCategories = ["Tops", "Tshirts", "Dress", "Tops & Shirts", "Jeans", "Saree"];

    const response = await request.get("https://automationexercise.com/api/productsList");
    expect(response.status()).toBe(200);

    const { responseCode, products } = await response.json();
    expect(responseCode).toBe(200);
    expect(products.length).toBeGreaterThan(0);

    const actualCategories = [...new Set<string>(products.map((p: any) => p.category.category))];

    // Order-independent, exact match: catches both missing and unexpected categories.
    expect(actualCategories.sort()).toEqual([...expectedCategories].sort());
})

// 1.2 FIXME
test("GET requests succeed", async ({ request }) => {
    let response = await request.get("https://automationexercise.com/api/productsList");

    const responseCode = (await response.json()).responseCode;
    expect(responseCode).toBe(200);

    response = await request.get("https://automationexercise.com/api/brandsList");

    const responseCode1 = (await response.json()).responseCode;
    expect(responseCode1).toEqual(200);

    response = await request.get("https://automationexercise.com/api/getUserDetailByEmail?email=test@test.com");

    const responseCode2 = (await response.json()).responseCode;
    expect(responseCode2).toEqual(200);
})