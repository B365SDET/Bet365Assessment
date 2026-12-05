import type { TestDetails } from "@playwright/test";

/**
 * Traceability metadata for a test, written onto the test using Playwright's built-in
 * `tag` and `annotation` details (no custom runtime, no effect on test behaviour).
 *
 * - Tags allow filtering at run time, e.g. `npx playwright test --grep @api` or `--grep @critical`.
 * - Annotations carry the traceability fields that the dashboard reporter
 *   (reporters/dashboard/dashboard-reporter.ts) reads to build the traceability matrix.
 */

/** "framework": self-tests of the test framework itself (self-healing, retry, schema drift, data sources). */
export type Layer = "api" | "ui" | "framework";

/** Classification taxonomy. Keep in sync with CATEGORY_TAXONOMY in the dashboard reporter. */
export type Category =
    | "positive"
    | "negative"
    | "boundary"
    | "edge"
    | "functional"
    | "regression"
    | "smoke"
    | "integration"
    | "data-validation"
    | "error-handling"
    | "security";

export type Priority = "Critical" | "High" | "Medium" | "Low";

export interface TestMeta {
    /** Unique, stable test case ID, e.g. "TC-API-01". */
    id: string;
    /**
     * Requirement ID from REQUIREMENTS.md, e.g. "1.1".
     * Use `null` together with `scope: "additional"` for coverage beyond the written requirements.
     */
    requirement: string | null;
    /** "requirement" (default): verifies a written requirement. "additional": extra coverage (negative, boundary, ...). */
    scope?: "requirement" | "additional";
    /** For additional tests: what the test relates to, e.g. "Endpoint from requirement 1.2". */
    relatedTo?: string;
    /** Feature / module under test. */
    module: string;
    layer: Layer;
    categories: Category[];
    priority: Priority;
    preconditions: string;
    testData: string;
    expected: string;
}

export function meta(m: TestMeta): TestDetails {
    const scope = m.scope ?? "requirement";
    if (scope === "requirement" && !m.requirement) {
        throw new Error(`${m.id}: a requirement-scoped test needs a requirement ID`);
    }
    return {
        tag: [
            `@${m.layer}`, ...m.categories.map(c => `@${c}`), `@${m.priority.toLowerCase()}`,
            ...(scope === "additional" ? ["@additional"] : []),
        ],
        annotation: [
            { type: "test-id", description: m.id },
            ...(m.requirement ? [{ type: "requirement", description: m.requirement }] : []),
            { type: "scope", description: scope },
            ...(m.relatedTo ? [{ type: "related-to", description: m.relatedTo }] : []),
            { type: "module", description: m.module },
            { type: "priority", description: m.priority },
            { type: "preconditions", description: m.preconditions },
            { type: "test-data", description: m.testData },
            { type: "expected", description: m.expected },
        ],
    };
}
