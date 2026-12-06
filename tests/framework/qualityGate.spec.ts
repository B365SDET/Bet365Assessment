import { test, expect } from "@playwright/test";
import { assessQuality, computeMetrics, type QualityTest } from "../../reporters/dashboard/quality";
import { meta } from "../support/testMeta";

const fw = (id: string, expected: string, testData: string) => meta({
    id, requirement: null, scope: "additional", relatedTo: "Test framework: report quality gate",
    module: "Framework › Quality gate", layer: "framework", categories: ["functional", "regression"],
    priority: "High", preconditions: "None (pure function)", testData, expected,
});

/** A passing UI test on requirement 1.4; override fields per scenario. */
const t = (over: Partial<QualityTest> = {}): QualityTest => ({
    key: over.id ?? "chromium-TC-1", id: "TC-1", status: "passed", attempts: 1, durationMs: 100,
    priority: "Medium", severity: null, requirement: "1.4", tags: ["ui"],
    selfHeals: [], apiRetries: [], schemaDrift: [], ...over,
});
const passingReq = [{ id: "1.4", coverage: "passing" }];
const sets = (tests: QualityTest[]) => [{ cases: tests.map(x => ({ runs: [{ status: x.status }] })) }];
const assess = (tests: QualityTest[], reqs = passingReq, runStatus = "passed") =>
    assessQuality(tests, reqs, runStatus, computeMetrics(tests, reqs, sets(tests)));

test("clean run is PASS and READY", fw("TC-FW-15", "Execution PASS, release READY", "2 passing tests"), () => {
    const q = assess([t(), t({ id: "TC-2", key: "k2" })]);
    expect(q.execution.status).toBe("PASS");
    expect(q.release.status).toBe("READY");
});

test("an open High-severity known defect makes a green run NOT READY", fw("TC-FW-16",
    "Execution PARTIAL (nothing failed unexpectedly), release NOT READY", "1 passed + 1 known defect, severity High"), () => {
    const q = assess([t(), t({ id: "TC-2", key: "k2", status: "known defect", severity: "High", requirement: null })]);
    expect(q.execution.status).toBe("PARTIAL");
    expect(q.release.status).toBe("NOT READY");
});

test("a Low-priority failure is FAIL but only a release risk", fw("TC-FW-17",
    "Execution FAIL, release READY WITH RISKS", "1 failed test, priority Low, no requirement"), () => {
    const q = assess([t(), t({ id: "TC-2", key: "k2", status: "failed", priority: "Low", requirement: null })]);
    expect(q.execution.status).toBe("FAIL");
    expect(q.release.status).toBe("READY WITH RISKS");
});

test("a high pass rate does not hide a requirement without passing coverage", fw("TC-FW-18",
    "Release NOT READY although 99% of tests passed", "99 passing tests, requirement 1.1 not covered"), () => {
    const many = Array.from({ length: 99 }, (_, i) => t({ id: `TC-${i}`, key: `k${i}` }));
    const q = assess(many, [...passingReq, { id: "1.1", coverage: "not covered" }]);
    expect(q.release.status).toBe("NOT READY");
    expect(q.release.findings.map(f => f.text).join()).toContain("1.1");
});

test("skipped tests make the run INCOMPLETE; an interrupted run is BLOCKED", fw("TC-FW-19",
    "INCOMPLETE with a skipped test; BLOCKED (and NOT READY) when the run was interrupted", "1 passed + 1 skipped; run status interrupted"), () => {
    const tests = [t(), t({ id: "TC-2", key: "k2", status: "skipped" })];
    expect(assess(tests).execution.status).toBe("INCOMPLETE");
    const interrupted = assess(tests, passingReq, "interrupted");
    expect(interrupted.execution.status).toBe("BLOCKED");
    expect(interrupted.release.status).toBe("NOT READY");
});

test("metrics: rates, completion and reliability", fw("TC-FW-20",
    "Pass 50%, failure 25%, completion 80%, reliability 75%", "2 passed, 1 flaky, 1 failed, 1 skipped"), () => {
    const tests = [
        t({ id: "A", key: "a" }), t({ id: "B", key: "b" }), t({ id: "C", key: "c", status: "flaky", attempts: 2 }),
        t({ id: "D", key: "d", status: "failed" }), t({ id: "E", key: "e", status: "skipped" }),
    ];
    const m = computeMetrics(tests, passingReq, sets(tests));
    expect(m).toMatchObject({ executed: 4, passRate: 50, failureRate: 25, completionRate: 80, reliability: 75, scenarioCoverage: 80 });
});
