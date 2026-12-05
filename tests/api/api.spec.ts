import { test, expect, APIResponse } from "@playwright/test";
import { meta } from "../support/testMeta";
import { apiGet } from "../support/apiClient";
import { API_BASE_URL } from "../support/apiConfig";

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
test("productsList returns the expected product categories", meta({
    id: "TC-API-01",
    requirement: "1.1",
    module: "Products API",
    layer: "api",
    categories: ["positive", "functional", "data-validation"],
    priority: "High",
    preconditions: "Products API is reachable",
    testData: "GET /api/productsList (no parameters)",
    expected: "HTTP 200, responseCode 200, and the distinct product categories equal exactly: Tops, Tshirts, Dress, Tops & Shirts, Jeans, Saree",
}), async ({ request }) => {
    const expectedCategories = ["Tops", "Tshirts", "Dress", "Tops & Shirts", "Jeans", "Saree"];

    const response = await apiGet(request, `${API_BASE_URL}/productsList`, undefined, { schema: "productsList" });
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
const endpoints = [
    {
        id: "TC-API-02", name: "productsList", path: "/productsList", module: "Products API",
        priority: "High", categories: ["positive", "smoke", "regression"],
        preconditions: "Products API is reachable",
    },
    {
        id: "TC-API-03", name: "brandsList", path: "/brandsList", module: "Brands API",
        priority: "Medium", categories: ["positive", "smoke", "regression"],
        preconditions: "Brands API is reachable",
    },
    {
        id: "TC-API-04", name: "getUserDetailByEmail", path: "/getUserDetailByEmail", module: "User API",
        priority: "Medium", categories: ["positive", "smoke"], params: { email: "test@test.com" },
        // NOTE: depends on an account with this email existing on the shared public site.
        preconditions: "User API is reachable; an account registered with test@test.com exists (shared public data)",
    },
] as const;

test.describe("GET endpoints return 200", () => {
    for (const endpoint of endpoints) {
        const params = "params" in endpoint ? { ...endpoint.params } : undefined;
        test(`${endpoint.name} returns 200`, meta({
            id: endpoint.id,
            requirement: "1.2",
            module: endpoint.module,
            layer: "api",
            categories: [...endpoint.categories],
            priority: endpoint.priority,
            preconditions: endpoint.preconditions,
            testData: `GET /api${endpoint.path}${params ? ` with ${new URLSearchParams(params)}` : ""}`,
            expected: "HTTP 200 and body responseCode 200",
        }), async ({ request }) => {
            const response = await apiGet(request, `${API_BASE_URL}${endpoint.path}`, params, { schema: endpoint.name });
            await expectSuccessfulResponse(response);
        });
    }
});
