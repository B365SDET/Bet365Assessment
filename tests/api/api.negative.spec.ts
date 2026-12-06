import { test, expect, APIResponse } from "@playwright/test";
import { randomUUID } from "crypto";
import { meta } from "../support/testMeta";
import { knownDefect } from "../support/knownDefect";
import { apiGet, apiRequest } from "../support/apiClient";
import { API_BASE_URL } from "../support/apiConfig";

/**
 * ADDITIONAL COVERAGE (beyond REQUIREMENTS.md): negative, boundary, edge-case and
 * security-related functional checks for the endpoints used by the assessment.
 * Expected values below were observed against the live API before automating them.
 *
 * Contract note: this API signals errors through the JSON body (`responseCode`, `message`)
 * while returning HTTP 200. These tests assert the body contract; the HTTP status is kept in
 * each test's attached evidence rather than asserted, so a future move to proper HTTP error
 * codes is a deliberate contract change to review, not an incidental failure here.
 */

test.use({ extraHTTPHeaders: { Accept: "application/json" } });

async function expectApiError(response: APIResponse, responseCode: number, message: string | RegExp) {
    const body = await response.json();
    expect(body.responseCode, `body.responseCode for ${response.url()}`).toBe(responseCode);
    expect(body.message).toMatch(message);
    return body;
}

async function searchProducts(request: Parameters<typeof apiGet>[0], term: string) {
    const response = await apiRequest(request, "POST", `${API_BASE_URL}/searchProduct`, { form: { search_product: term }, idempotent: true });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.responseCode).toBe(200);
    expect(Array.isArray(body.products), "products is an array").toBe(true);
    return body.products as { name: string; category: { category: string } }[];
}

const additional = { scope: "additional", requirement: null, layer: "api" } as const;

test.describe("Unsupported HTTP methods are rejected", () => {
    test("POST to productsList is rejected with 405", meta({
        ...additional,
        id: "TC-API-05",
        relatedTo: "productsList endpoint (requirements 1.1, 1.2)",
        module: "Products API",
        categories: ["negative", "error-handling"],
        priority: "Medium",
        preconditions: "Products API is reachable",
        testData: "POST /api/productsList (method not supported)",
        expected: 'responseCode 405, message "This request method is not supported."',
    }), async ({ request }) => {
        const response = await apiRequest(request, "POST", `${API_BASE_URL}/productsList`);
        await expectApiError(response, 405, "This request method is not supported.");
    });

    test("PUT to brandsList is rejected with 405", meta({
        ...additional,
        id: "TC-API-06",
        relatedTo: "brandsList endpoint (requirement 1.2)",
        module: "Brands API",
        categories: ["negative", "error-handling"],
        priority: "Medium",
        preconditions: "Brands API is reachable",
        testData: "PUT /api/brandsList (method not supported)",
        expected: 'responseCode 405, message "This request method is not supported."',
    }), async ({ request }) => {
        const response = await apiRequest(request, "PUT", `${API_BASE_URL}/brandsList`);
        await expectApiError(response, 405, "This request method is not supported.");
    });
});

test.describe("getUserDetailByEmail input validation", () => {
    test("missing email parameter is rejected with 400", meta({
        ...additional,
        id: "TC-API-07",
        relatedTo: "getUserDetailByEmail endpoint (requirement 1.2)",
        module: "User API",
        categories: ["negative", "error-handling", "data-validation"],
        priority: "Medium",
        preconditions: "User API is reachable",
        testData: "GET /api/getUserDetailByEmail with no query parameters",
        expected: 'responseCode 400, message says the email parameter is missing',
    }), async ({ request }) => {
        const response = await apiGet(request, `${API_BASE_URL}/getUserDetailByEmail`);
        await expectApiError(response, 400, /email parameter is missing/);
    });

    test("unknown email returns 404 and no user", meta({
        ...additional,
        id: "TC-API-08",
        relatedTo: "getUserDetailByEmail endpoint (requirement 1.2)",
        module: "User API",
        categories: ["negative"],
        priority: "Medium",
        preconditions: "User API is reachable",
        testData: "Randomly generated, never-registered email on the reserved .invalid domain",
        expected: 'responseCode 404, message "Account not found...", no user object',
    }), async ({ request }) => {
        // Random address so the test cannot be broken by someone registering it on the shared site.
        const email = `no-such-user-${randomUUID()}@example.invalid`;
        const response = await apiGet(request, `${API_BASE_URL}/getUserDetailByEmail`, { email });
        const body = await expectApiError(response, 404, /Account not found/);
        expect(body.user).toBeUndefined();
    });

    test("empty email value does not return a user record", meta({
        ...additional,
        id: "TC-API-09",
        relatedTo: "getUserDetailByEmail endpoint (requirement 1.2)",
        module: "User API",
        categories: ["boundary", "security", "data-validation"],
        priority: "High",
        preconditions: "User API is reachable",
        testData: "GET /api/getUserDetailByEmail?email= (empty string)",
        expected: "The request is rejected (e.g. 400/404) and no user record or personal data is returned",
    }), async ({ request }) => {
        // KNOWN DEFECT: the API currently returns 200 with a stored user's personal details
        // for an empty email. test.fail() documents it and keeps the suite green; when the defect
        // is fixed, this test "unexpectedly passes" and fails the run, prompting removal of the marker.
        knownDefect({
            id: "BVA-01",
            severity: "High",
            summary: "empty email returns 200 with a stored user's personal details (data validation / data exposure)",
        });

        const response = await apiGet(request, `${API_BASE_URL}/getUserDetailByEmail`, { email: "" });
        const body = await response.json();
        // Assert on presence only: asserting on body.user directly would print the returned
        // personal data into the failure message and every report (evidence is redacted separately).
        expect("user" in body, "no user record should be returned for an empty email").toBe(false);
        expect(body.responseCode).not.toBe(200);
    });
});

test.describe("searchProduct", () => {
    test("a real term returns only matching products (control)", meta({
        ...additional,
        id: "TC-API-10",
        relatedTo: "Products catalogue (supports the edge/security search checks)",
        module: "Search API",
        categories: ["positive", "functional", "data-validation"],
        priority: "Medium",
        preconditions: "Search API is reachable",
        testData: 'POST /api/searchProduct with search_product="jeans"',
        expected: "Non-empty result; every product's name or category contains the term (case-insensitive)",
    }), async ({ request }) => {
        // Control test: proves search genuinely filters, so the empty results asserted in the
        // edge/security tests below are meaningful (not just a broken search returning nothing).
        const term = "jeans";
        const products = await searchProducts(request, term);
        expect(products.length).toBeGreaterThan(0);
        for (const p of products) {
            expect(`${p.name} ${p.category.category}`.toLowerCase(), `product "${p.name}" matches "${term}"`).toContain(term);
        }
    });

    test("a term with no matches returns an empty list", meta({
        ...additional,
        id: "TC-API-11",
        relatedTo: "Products catalogue",
        module: "Search API",
        categories: ["edge"],
        priority: "Low",
        preconditions: "Search API is reachable",
        testData: "Random, non-existent search term",
        expected: "responseCode 200 and products: []",
    }), async ({ request }) => {
        const products = await searchProducts(request, `zz-no-match-${randomUUID()}`);
        expect(products).toEqual([]);
    });

    test("SQL-injection-style input is treated as plain text", meta({
        ...additional,
        id: "TC-API-12",
        relatedTo: "Products catalogue",
        module: "Search API",
        categories: ["security", "negative", "edge"],
        priority: "High",
        preconditions: "Search API is reachable",
        testData: `search_product="' OR 1=1 --"`,
        expected: "No error and no catalogue dump: responseCode 200 and products: []",
    }), async ({ request }) => {
        // If the input were interpolated into a query, "OR 1=1" would match every product.
        const products = await searchProducts(request, "' OR 1=1 --");
        expect(products).toEqual([]);
    });
});
