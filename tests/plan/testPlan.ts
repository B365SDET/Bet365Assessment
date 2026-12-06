/**
 * Test plan and test-set definitions, rendered at the top of the dashboard report
 * (reporters/dashboard). The plan text is authored here; everything numeric in the report
 * (test counts, statuses, browsers, durations) comes from the actual run, never from this file.
 */

export interface TestSetDefinition {
    id: string;
    name: string;
    objective: string;
    /** Spec file (relative to the repo root) whose tests belong to this set. */
    file: string;
    /** Optional: only test IDs matching this pattern (when one spec file feeds several sets). */
    ids?: RegExp;
    /** How the cases are designed / where their data comes from. */
    technique: string;
}

export const TEST_SETS: TestSetDefinition[] = [
    {
        id: "TS-01", name: "Products & Brands API (requirements 1.1, 1.2)", file: "tests/api/api.spec.ts",
        objective: "The catalogue APIs return the expected categories and every listed GET endpoint answers 200 at HTTP and body level.",
        technique: "Requirement-based; one data-driven test per endpoint; schema-drift check against committed baselines",
    },
    {
        id: "TS-02", name: "Category navigation, UI (requirement 1.3)", file: "tests/e2e/e2e.spec.ts", ids: /^TC-UI-01$/,
        objective: "Expanding the Men category shows exactly the expected sub-categories, in order, visibly.",
        technique: "Requirement-based; web-first assertions; run on Chromium, Firefox and WebKit",
    },
    {
        id: "TS-03", name: "Add to cart, UI (requirement 1.4)", file: "tests/e2e/e2e.spec.ts", ids: /^TC-UI-02$/,
        objective: "A user can add a product and the cart holds it with the correct name, price, quantity and total, persisting on reload.",
        technique: "Requirement-based; outcome verified in the cart, not only the confirmation modal; 3 browsers",
    },
    {
        id: "TS-04", name: "API negative, validation & security", file: "tests/api/api.negative.spec.ts",
        objective: "The APIs reject unsupported methods and invalid input with the documented error codes and never leak data.",
        technique: "Negative testing, boundary value analysis (empty / missing / unknown email), injection-style input",
    },
    {
        id: "TS-05", name: "Product search, data-driven from Excel", file: "tests/api/search.datadriven.spec.ts",
        objective: "Search returns only relevant products for known terms, is case-insensitive and returns nothing for unknown terms.",
        technique: "Data-driven: one case per row of tests/data/testData.xlsx › SearchProducts (equivalence classes + edge case)",
    },
    {
        id: "TS-06", name: "Cart behaviour: boundary & edge, UI", file: "tests/e2e/cart.extended.spec.ts",
        objective: "Quantity aggregation, empty-cart state and removal behave correctly and persist.",
        technique: "Boundary (quantity 1 → 2), edge cases (empty session, remove last item); 3 browsers",
    },
    {
        id: "TS-07", name: "Add to cart, data-driven from database, UI", file: "tests/e2e/cart.datadriven.spec.ts",
        objective: "Listed and cart prices match the reference data for several products and quantities.",
        technique: "Data-driven: one case per enabled row of the SQLite cart_cases table (tests/data/seed.sql); 3 browsers",
    },
    {
        id: "TS-08", name: "Framework: self-healing locators", file: "tests/framework/selfHealing.spec.ts",
        objective: "Healing uses fallbacks only when needed, always reports it, and never applies an AI suggestion.",
        technique: "Offline component tests on local HTML; AI suggester stubbed",
    },
    {
        id: "TS-09", name: "Framework: API client retry", file: "tests/framework/apiRetry.spec.ts",
        objective: "Only transient errors on idempotent requests are retried, and every retry is recorded.",
        technique: "Offline tests against a scripted local HTTP server",
    },
    {
        id: "TS-10", name: "Framework: API schema drift", file: "tests/framework/schemaDrift.spec.ts",
        objective: "Contract changes (added, removed, renamed, re-typed fields) are detected without false positives.",
        technique: "Unit tests of the shape comparison",
    },
    {
        id: "TS-11", name: "Framework: test data sources", file: "tests/framework/dataSources.spec.ts",
        objective: "Invalid spreadsheet or database rows fail fast with a precise location.",
        technique: "Negative tests with a generated workbook and the seed database",
    },
    {
        id: "TS-12", name: "Framework: report quality gate", file: "tests/framework/qualityGate.spec.ts",
        objective: "Execution status and release readiness follow the documented rules; a high pass rate never hides a critical defect or a coverage gap.",
        technique: "Unit tests of the verdict rules and metrics (reporters/dashboard/quality.ts)",
    },
];

export interface PlanSection {
    title: string;
    items: string[];
}

export const TEST_PLAN = {
    title: "Test Plan: automationexercise.com",
    version: "1.0",
    objective:
        "Verify the written requirements (REQUIREMENTS.md 1.1 to 1.4) for the product APIs, category navigation and " +
        "add-to-cart, add risk-based negative, boundary and data-driven coverage around them, and prove that the test " +
        "framework's own safety features (self-healing, retry, schema drift, data validation) work as reported.",
    sections: [
        {
            title: "Scope: in",
            items: [
                "Products, Brands, User and Search APIs (status codes, body response codes, data, contract shape)",
                "Home page category sidebar and product listing",
                "Add to cart, cart contents, quantity aggregation, removal and persistence",
                "Cross-browser behaviour on Chromium, Firefox and WebKit (desktop)",
                "Test framework capabilities used by the suite",
            ],
        },
        {
            title: "Scope: out",
            items: [
                "Sign-up, login, checkout and payment",
                "Third-party ads and consent banners (blocked by design: not part of the application under test)",
                "Performance / load, visual regression, accessibility and mobile viewports",
            ],
        },
        {
            title: "Approach",
            items: [
                "Risk-based: Critical/High priority on the cart and catalogue paths users and revenue depend on",
                "Layers: API tests for data and contracts (fast, run once), UI tests for user journeys (run on 3 browsers), framework self-tests (offline)",
                "Techniques: requirement-based, equivalence partitioning, boundary value analysis, negative testing, data-driven (Excel, SQLite)",
                "Page Object Model with components injected by fixtures; self-healing locators with every heal reported",
                "Every test is independent (fresh browser context) and runs fully in parallel",
            ],
        },
        {
            title: "Test data",
            items: [
                "Search cases: tests/data/testData.xlsx (editable in Excel; rows validated)",
                "Cart reference data: tests/data/seed.sql (SQLite, in memory) or an external DB file via TEST_DATA_DB",
                "Catalogue values read at run time where the requirement compares page to page; reference prices from the DB where the data itself is under test",
                "Shared public site data (e.g. the test@test.com account) is a documented dependency",
            ],
        },
        {
            title: "Entry criteria",
            items: [
                "Site and APIs reachable at the configured BASE_URL / API_BASE_URL",
                "Strict TypeScript check passes (npm run typecheck)",
                "Schema baselines recorded for the API contracts under test",
            ],
        },
        {
            title: "Exit criteria",
            items: [
                "Every requirement covered by at least one passing test on every browser",
                "No failed tests; flaky tests investigated and classified (product, test or environment)",
                "Known defects reproduced, tracked with test.fail() and reported",
                "No unreviewed self-heals or schema drift",
                "Release readiness READY (or READY WITH RISKS with every risk accepted); rules are shown in the report",
            ],
        },
        {
            title: "Risks & mitigations",
            items: [
                "Shared public site returns intermittent 503 (\"queue full\") → one retry, failures with 5xx classified as environment issues",
                "Google vignette ads intercept clicks → ad hosts blocked at network level",
                "Markup changes break locators → self-healing fallbacks, heals reported for page-object updates",
                "API contract changes → schema-drift detection against committed baselines",
                "Shared, mutable public data → tests avoid relying on it except where documented",
            ],
        },
        {
            title: "Defect management",
            items: [
                "Failures carry the reason, steps, screenshot, video and trace in this report",
                "Known defects are tracked with knownDefect({ id, severity, summary }) (test.fail() + severity); an open Critical/High defect makes the release NOT READY",
                "Known defect BVA-01 (TC-API-09, High): empty email returns a stored user's personal details, kept as an expected failure until fixed",
            ],
        },
        {
            title: "Deliverables",
            items: [
                "This report (test plan, test sets, execution results, evidence) and the Playwright HTML report",
                "Source: tests/, SOLUTIONS.md (design decisions and validation)",
            ],
        },
    ] as PlanSection[],
};
