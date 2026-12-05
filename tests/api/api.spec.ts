import { test, expect, APIResponse } from "@playwright/test";

const API_BASE_URL = "https://automationexercise.com/api";

// Scoped to the API tests only (previously set globally, which also affected E2E browser requests).
test.use({ extraHTTPHeaders: { Accept: "application/json" } });

/**
 * This API reports failures in the JSON body (`responseCode`) while often still returning
 * HTTP 200, so a successful call must be verified at BOTH levels.
 */
async function expectSuccessfulResponse(response: APIResponse) {
    expect(response.status(), `HTTP status for ${response.url()}`).toBe(200);

    const body = await response.json();
    expect(body.responseCode, `body.responseCode for ${response.url()}`).toBe(200);
    return body;
}

// 1.1 FIXED
// Root cause: the test asserted that EVERY product's category was "Saree", but the
// requirement is that the SET of categories across all products matches the expected list.
// The hardcoded product count (34) was also removed: it is not part of the requirement
// and breaks whenever the catalogue changes.
test("productsList returns the expected product categories", async ({ request }) => {
    const expectedCategories = ["Tops", "Tshirts", "Dress", "Tops & Shirts", "Jeans", "Saree"];

    const response = await request.get(`${API_BASE_URL}/productsList`);
    const { products } = await expectSuccessfulResponse(response);
    expect(products.length).toBeGreaterThan(0);

    const actualCategories = [...new Set<string>(products.map((p: any) => p.category.category))];

    // Order-independent, exact match: catches both missing and unexpected categories.
    expect(actualCategories.sort()).toEqual([...expectedCategories].sort());
})

// 1.2 IMPROVED
// - One test per endpoint (data-driven): a failure in one endpoint no longer hides the
//   others, and the report names exactly which endpoint broke.
// - Asserts the real HTTP status as well as the body's responseCode.
// - Query parameters are passed via `params` (properly URL-encoded) instead of string concatenation.
// - Removed duplicated URLs and the reused `let response` / responseCode1/2 variables.
const endpoints: { name: string; path: string; params?: Record<string, string> }[] = [
    { name: "productsList", path: "/productsList" },
    { name: "brandsList", path: "/brandsList" },
    // NOTE: depends on an account with this email existing on the shared public site.
    { name: "getUserDetailByEmail", path: "/getUserDetailByEmail", params: { email: "test@test.com" } },
];

test.describe("GET endpoints return 200", () => {
    for (const { name, path, params } of endpoints) {
        test(`${name} returns 200`, async ({ request }) => {
            const response = await request.get(`${API_BASE_URL}${path}`, { params });
            await expectSuccessfulResponse(response);
        });
    }
});
