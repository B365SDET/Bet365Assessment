import * as fs from "fs";
import * as path from "path";
import type { Status } from "./dashboard-reporter";

/**
 * Quality metrics, verdicts and execution history for the dashboard.
 *
 * Two separate verdicts, by design:
 *  - Execution status: did the run execute completely and cleanly? (a property of the run)
 *  - Release readiness: is the product fit to release, given what the run found? (a quality judgement)
 * A green run can still be NOT READY (e.g. an open High-severity defect reproduced by test.fail()), and a
 * high pass rate never hides a critical failure or a requirement without passing coverage.
 * The rules below are rendered verbatim in the report, so the verdict is always explainable.
 */

/** The fields of a described test that the quality rules need. */
export interface QualityTest {
    key: string;
    id: string | null;
    status: Status;
    attempts: number;
    durationMs: number;
    priority: string | null;
    severity: string | null;
    requirement: string | null;
    tags: string[];
    selfHeals: string[];
    apiRetries: string[];
    schemaDrift: string[];
}

export interface QualityRequirement {
    id: string;
    coverage: string;
}

export interface QualitySet {
    cases: { runs: { status: Status }[] }[];
}

export type ExecutionStatus = "PASS" | "FAIL" | "PARTIAL" | "INCOMPLETE" | "BLOCKED";
export type ReleaseReadiness = "READY" | "READY WITH RISKS" | "NOT READY";

export interface Metrics {
    total: number;
    executed: number;
    passed: number;
    failed: number;
    flaky: number;
    knownDefects: number;
    skipped: number;
    blocked: number;
    pending: number;
    notRun: number;
    /** passed / executed (flaky and known defects are not counted as passed). */
    passRate: number;
    /** (failed + known defects) / executed. */
    failureRate: number;
    /** executed / total. */
    completionRate: number;
    requirements: { total: number; covered: number; passing: number };
    /** requirements with at least one test / all requirements. */
    requirementsCoverage: number;
    scenarios: { total: number; executed: number };
    /** test cases executed at least once / all planned test cases. */
    scenarioCoverage: number;
    /** Sum of test durations (work done), not wall-clock time. */
    totalTestTimeMs: number;
    avgDurationMs: number;
    /** Executions that reached their outcome on the first attempt with no self-heal or API retry. */
    reliability: number;
    selfHeals: number;
    apiRetries: number;
    schemaDrift: number;
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const isFramework = (t: QualityTest) => t.tags.includes("framework");
/** Framework self-tests heal and retry on purpose; only product tests count towards those signals. */
const productHeals = (t: QualityTest) => (isFramework(t) ? 0 : t.selfHeals.length);
const productRetries = (t: QualityTest) => (isFramework(t) ? 0 : t.apiRetries.length);

export function computeMetrics(tests: QualityTest[], requirements: QualityRequirement[], sets: QualitySet[]): Metrics {
    const count = (s: Status) => tests.filter(t => t.status === s).length;
    const passed = count("passed"), failed = count("failed"), flaky = count("flaky"), knownDefects = count("known defect");
    const executed = passed + failed + flaky + knownDefects;
    const executedTests = tests.filter(t => ["passed", "failed", "flaky", "known defect"].includes(t.status));
    const stable = executedTests.filter(t => t.attempts === 1 && productHeals(t) === 0 && productRetries(t) === 0).length;
    const cases = sets.flatMap(s => s.cases);
    const totalTestTimeMs = executedTests.reduce((n, t) => n + t.durationMs, 0);
    const covered = requirements.filter(r => r.coverage !== "not covered").length;
    const scenariosExecuted = cases.filter(c => c.runs.some(r => ["passed", "failed", "flaky", "known defect"].includes(r.status))).length;
    return {
        total: tests.length,
        executed,
        passed,
        failed,
        flaky,
        knownDefects,
        skipped: count("skipped"),
        blocked: count("blocked"),
        pending: count("pending"),
        notRun: count("not run"),
        passRate: pct(passed, executed),
        failureRate: pct(failed + knownDefects, executed),
        completionRate: pct(executed, tests.length),
        requirements: { total: requirements.length, covered, passing: requirements.filter(r => r.coverage === "passing").length },
        requirementsCoverage: pct(covered, requirements.length),
        scenarios: { total: cases.length, executed: scenariosExecuted },
        scenarioCoverage: pct(scenariosExecuted, cases.length),
        totalTestTimeMs,
        avgDurationMs: executed ? Math.round(totalTestTimeMs / executed) : 0,
        reliability: pct(stable, executed),
        selfHeals: tests.reduce((n, t) => n + productHeals(t), 0),
        apiRetries: tests.reduce((n, t) => n + productRetries(t), 0),
        schemaDrift: tests.reduce((n, t) => n + t.schemaDrift.length, 0),
    };
}

/** Rules shown in the report, in evaluation order: the first that matches decides the verdict. */
export const RULES = {
    execution: [
        { status: "BLOCKED", when: "The run was interrupted or timed out, a test is blocked, or no test executed" },
        { status: "FAIL", when: "At least one test failed unexpectedly (after retries)" },
        { status: "INCOMPLETE", when: "No failures, but some tests were skipped, pending (test.fixme) or not run" },
        { status: "PARTIAL", when: "Everything executed with no unexpected failure, but there were flaky tests, known defects, self-heals, API retries or schema drift" },
        { status: "PASS", when: "Every test executed and passed on its first attempt, with none of the above" },
    ] as { status: ExecutionStatus; when: string }[],
    release: [
        { status: "NOT READY", when: "Execution is BLOCKED; or a Critical/High failure or open known defect; or a requirement without passing coverage on every browser; or schema drift on a requirement's API" },
        { status: "READY WITH RISKS", when: "Only Medium/Low failures or defects, flaky tests, self-heals, API retries, other schema drift, or tests not executed" },
        { status: "READY", when: "None of the above" },
    ] as { status: ReleaseReadiness; when: string }[],
    severity: "A failure's severity is its known-defect severity (tests/support/knownDefect.ts) if set, otherwise the test's priority.",
};

export interface Finding {
    level: "blocker" | "risk";
    text: string;
}

export function assessQuality(tests: QualityTest[], requirements: QualityRequirement[], runStatus: string, m: Metrics) {
    const label = (t: QualityTest) => t.id ?? t.key;
    const severityOf = (t: QualityTest) => t.severity ?? t.priority ?? "Medium";
    const isHigh = (t: QualityTest) => ["Critical", "High"].includes(severityOf(t));
    const list = (ts: QualityTest[]) => [...new Set(ts.map(label))].join(", ");

    // ---- Execution status ----
    const executionReasons: string[] = [];
    if (runStatus === "interrupted" || runStatus === "timedout") executionReasons.push(`Run ${runStatus}`);
    if (m.blocked) executionReasons.push(`${m.blocked} blocked`);
    if (m.total && !m.executed) executionReasons.push("No test executed");
    const blocked = executionReasons.length > 0;
    if (m.failed) executionReasons.push(`${m.failed} failed`);
    if (m.skipped + m.pending + m.notRun) executionReasons.push(`${m.skipped + m.pending + m.notRun} not executed (skipped ${m.skipped}, pending ${m.pending}, not run ${m.notRun})`);
    const partialSignals = [
        [m.flaky, "flaky"], [m.knownDefects, "known defect(s) reproduced"], [m.selfHeals, "self-heal(s)"],
        [m.apiRetries, "API retry(ies)"], [m.schemaDrift, "schema drift finding(s)"],
    ] as const;
    for (const [n, what] of partialSignals) if (n) executionReasons.push(`${n} ${what}`);

    const executionStatus: ExecutionStatus =
        blocked ? "BLOCKED"
            : m.failed ? "FAIL"
                : m.skipped + m.pending + m.notRun ? "INCOMPLETE"
                    : partialSignals.some(([n]) => n) ? "PARTIAL"
                        : "PASS";

    // ---- Release readiness ----
    const findings: Finding[] = [];
    const failed = tests.filter(t => t.status === "failed");
    const defects = tests.filter(t => t.status === "known defect");
    if (executionStatus === "BLOCKED") findings.push({ level: "blocker", text: "Execution is blocked: results are not conclusive" });
    const highFailed = failed.filter(isHigh), lowFailed = failed.filter(t => !isHigh(t));
    const highDefects = defects.filter(isHigh), lowDefects = defects.filter(t => !isHigh(t));
    if (highFailed.length) findings.push({ level: "blocker", text: `Critical/High failure: ${list(highFailed)}` });
    if (highDefects.length) findings.push({ level: "blocker", text: `Open Critical/High known defect: ${list(highDefects)}` });
    const weakReqs = requirements.filter(r => !["passing", "flaky"].includes(r.coverage));
    if (weakReqs.length) findings.push({ level: "blocker", text: `Requirement without passing coverage: ${weakReqs.map(r => `${r.id} (${r.coverage})`).join(", ")}` });
    const reqDrift = tests.filter(t => t.requirement && t.schemaDrift.length);
    if (reqDrift.length) findings.push({ level: "blocker", text: `Schema drift on a requirement's API: ${list(reqDrift)}` });

    if (lowFailed.length) findings.push({ level: "risk", text: `Medium/Low failure: ${list(lowFailed)}` });
    if (lowDefects.length) findings.push({ level: "risk", text: `Open Medium/Low known defect: ${list(lowDefects)}` });
    const flaky = tests.filter(t => t.status === "flaky");
    if (flaky.length) findings.push({ level: "risk", text: `Flaky: ${list(flaky)}` });
    if (m.selfHeals) findings.push({ level: "risk", text: `${m.selfHeals} self-heal(s): page objects need updating` });
    if (m.apiRetries) findings.push({ level: "risk", text: `${m.apiRetries} API retry(ies): transient server errors` });
    const otherDrift = tests.filter(t => !t.requirement && t.schemaDrift.length);
    if (otherDrift.length) findings.push({ level: "risk", text: `Schema drift: ${list(otherDrift)}` });
    const notExecuted = m.skipped + m.pending + m.notRun;
    if (notExecuted) findings.push({ level: "risk", text: `${notExecuted} test(s) not executed` });

    const releaseStatus: ReleaseReadiness =
        findings.some(f => f.level === "blocker") ? "NOT READY"
            : findings.length ? "READY WITH RISKS"
                : "READY";

    return {
        execution: { status: executionStatus, reasons: executionReasons },
        release: { status: releaseStatus, findings },
        rules: RULES,
    };
}

// ---------------- Execution history ----------------

export interface HistoryRun {
    startTime: string;
    durationMs: number;
    commit: string | null;
    projects: string[];
    executionStatus: ExecutionStatus;
    releaseReadiness: ReleaseReadiness;
    metrics: Metrics;
    /** Test key (project + test ID) → status, for per-test stability and flaky rates. */
    results: Record<string, Status>;
}

export function readHistory(file: string): HistoryRun[] {
    try {
        const data = JSON.parse(fs.readFileSync(file, "utf8"));
        return Array.isArray(data) ? data : [];
    } catch {
        return [];
    }
}

/**
 * Appends this run to the history file (keeping the last `limit` runs) and returns the history.
 * DASHBOARD_HISTORY=off reads the history without recording this run (e.g. for ad-hoc debugging runs).
 */
export function recordRun(file: string, run: HistoryRun, limit: number): HistoryRun[] {
    const history = [...readHistory(file), run].slice(-limit);
    if (process.env.DASHBOARD_HISTORY === "off") return history;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(history)}\n`);
    return history;
}
