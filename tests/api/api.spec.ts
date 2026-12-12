import { test, expect } from "@playwright/test";
test.use({ baseURL: 'https://automationexercise.com' });

// 1.1 FIXME
test("Status Code 200", async ({ request }) => {
    const response = await request.get("/api/productsList");

    const { responseCode, products } = await response.json();

    expect(response).toBeOK();
    // Removed assert based on products count. Not a requirement.
    // Test now asserts the categories from the Requirements are present.
    const expectedCategories = ["Tops", "Tshirts", "Dress", "Tops & Shirts", "Jeans", "Saree"];
    const categories = products.map((p) => p.category.category);
    expect(categories).toEqual(expect.arrayContaining(expectedCategories));
})

// 1.2 FIXME
const endpoints: { name: string; path: string; params?: Record<string, string> }[] = [
  { name: 'productsList', path: '/api/productsList' },
  { name: 'brandsList',   path: '/api/brandsList' },
  { name: 'userDetail',   path: '/api/getUserDetailByEmail', params: { email: 'test@test.com' } },
];

for (const { name, path, params } of endpoints) {
  test(`GET ${name}`, async ({ request }) => {
    const response = await request.get(path, { params });

    await expect(response).toBeOK();
    const body = await response.json();
    expect(body.responseCode).toBe(200); 
  });
}