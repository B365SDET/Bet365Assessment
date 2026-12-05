import { test, expect } from "@playwright/test";
import { z } from "zod";
import { meta } from "../support/testMeta";
import { apiRequest } from "../support/apiClient";
import { API_BASE_URL } from "../support/apiConfig";
import { readExcelSheet } from "../support/data/excel";

/**
 * DATA-DRIVEN (Excel): one test per row of tests/data/testData.xlsx › SearchProducts.
 * Add a case by adding a row in Excel; no code change needed. Rows are schema-validated, so a typo
 * (e.g. expectation "match") fails test collection with the sheet and row number.
 */
const SearchCase = z.object({
    id: z.string().regex(/^TC-API-\d+$/),
    term: z.string().min(1),
    expectation: z.enum(["matches", "none"]),
    minResults: z.number().int().min(0),
    category: z.enum(["positive", "negative", "edge", "boundary"]),
    notes: z.string().nullable(),
});

const cases = readExcelSheet("SearchProducts", SearchCase);

test.use({ extraHTTPHeaders: { Accept: "application/json" } });

test.describe("Product search (data-driven from Excel)", () => {
    for (const c of cases) {
        test(`search "${c.term}" → ${c.expectation === "none" ? "no results" : "matching products"}`, meta({
            id: c.id,
            requirement: null,
            scope: "additional",
            relatedTo: "Search API (data-driven: testData.xlsx)",
            module: "Search API",
            layer: "api",
            categories: [c.category, "functional"],
            priority: "Medium",
            preconditions: "Search API is reachable",
            testData: `testData.xlsx › SearchProducts row ${c._row}: term "${c.term}"${c.notes ? ` (${c.notes})` : ""}`,
            expected: c.expectation === "none"
                ? "HTTP 200, responseCode 200 and an empty products list"
                : `HTTP 200, responseCode 200, at least ${c.minResults} product(s), and every product's name or category contains "${c.term}" (case-insensitive)`,
        }), async ({ request }) => {
            const response = await apiRequest(request, "POST", `${API_BASE_URL}/searchProduct`, {
                form: { search_product: c.term },
                idempotent: true,
                schema: c.expectation === "matches" ? "searchProduct" : undefined,
            });
            expect(response.status()).toBe(200);
            const body = await response.json();
            expect(body.responseCode).toBe(200);
            const products: { name: string; category: { category: string } }[] = body.products;

            if (c.expectation === "none") {
                expect(products).toEqual([]);
                return;
            }
            expect(products.length).toBeGreaterThanOrEqual(c.minResults);
            const term = c.term.toLowerCase();
            const unrelated = products
                .filter(p => !p.name.toLowerCase().includes(term) && !p.category.category.toLowerCase().includes(term))
                .map(p => p.name);
            expect(unrelated, `products matching neither name nor category for "${c.term}"`).toEqual([]);
        });
    }
});
