import { test, expect } from "@playwright/test";
import { compareShapes, hasDrift, inferShape, mergeShapes } from "../support/schemaDrift";
import { meta } from "../support/testMeta";

const fw = (id: string, expected: string, testData: string) => meta({
    id, requirement: null, scope: "additional", relatedTo: "Test framework: API schema drift",
    module: "Framework › Schema drift", layer: "framework", categories: ["functional", "data-validation"],
    priority: "High", preconditions: "None (pure function)", testData, expected,
});

const baseline = inferShape({ responseCode: 200, products: [{ id: 1, name: "Blue Top", price: "Rs. 500" }] });

test("identical shape reports no drift", fw("TC-FW-05", "No added/removed/changed fields", "Same body shape"), () => {
    const report = compareShapes(baseline, inferShape({ responseCode: 200, products: [{ id: 9, name: "X", price: "Rs. 1" }] }));
    expect(hasDrift(report)).toBe(false);
});

test("renamed field is reported as a possible rename", fw("TC-FW-06",
    "products[].name removed, products[].title added, flagged as a possible rename", "name → title"), () => {
    const report = compareShapes(baseline, inferShape({ responseCode: 200, products: [{ id: 1, title: "Blue Top", price: "Rs. 500" }] }));
    expect(report.removed).toEqual(["products[].name"]);
    expect(report.added).toEqual(["products[].title"]);
    expect(report.possibleRenames).toEqual([{ from: "products[].name", to: "products[].title" }]);
});

test("type change is reported", fw("TC-FW-07", "products[].price string → number", "price as number"), () => {
    const report = compareShapes(baseline, inferShape({ responseCode: 200, products: [{ id: 1, name: "A", price: 500 }] }));
    expect(report.typeChanged).toEqual([{ path: "products[].price", expected: ["string"], actual: ["number"] }]);
});

test("empty array does not report its element fields as removed", fw("TC-FW-08",
    "No drift for products: [] (nothing observable)", "products: []"), () => {
    expect(hasDrift(compareShapes(baseline, inferShape({ responseCode: 200, products: [] })))).toBe(false);
});

test("merged baselines accept every type seen", fw("TC-FW-09",
    "After merging string and null observations, both are accepted", "address: string, then null"), () => {
    const merged = mergeShapes(inferShape({ address: "x" }), inferShape({ address: null }));
    expect(merged.address).toEqual(["null", "string"]);
    expect(hasDrift(compareShapes(merged, inferShape({ address: null })))).toBe(false);
});
