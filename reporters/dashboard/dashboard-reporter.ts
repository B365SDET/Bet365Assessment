import type {
    FullConfig, FullResult, Reporter, Suite, TestCase, TestResult, TestStep,
} from "@playwright/test/reporter";
import { execSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { TEST_PLAN, TEST_SETS } from "../../tests/plan/testPlan";
import { assessQuality, computeMetrics, type HistoryRun, readHistory, recordRun } from "./quality";

/**
 * Custom Playwright reporter that builds a self-contained HTML test execution dashboard
 * from the REAL results of the run: status, durations, retries, steps, errors, evidence
 * (screenshots, API exchanges, traces) and requirement traceability.
 *
 * Traceability metadata comes from each test's annotations (see tests/support/testMeta.ts);
 * requirement text is parsed from REQUIREMENTS.md. Nothing in the report is hardcoded.
 *
 * Usage (playwright.config.ts):
 *   reporter: [['./reporters/dashboard/dashboard-reporter.ts', { outputFile: 'dashboard-report/index.html' }]]
 */

type Options = {
    outputFile?: string;
    requirementsFile?: string;
    title?: string;
    /** Execution history (git-ignored). Each run appends a summary; used for trends and flaky rates. */
    historyFile?: string;
    /** Number of runs kept in the history file. Default 30. */
    historyLimit?: number;
};

/**
 * "known defect": a test marked with test.fail() (documented product defect) that failed as expected.
 * If such a test unexpectedly passes, it is reported as "failed" so the stale marker gets noticed.
 * "pending":  marked test.fixme() (planned, not yet automatable).
 * "blocked":  not executed because the run was interrupted / timed out, or skipped with a reason
 *             starting "Blocked" (e.g. test.skip(cond, "Blocked: login service down")).
 */
export type Status = "passed" | "failed" | "flaky" | "skipped" | "not run" | "known defect" | "blocked" | "pending";

/** Classification taxonomy. Keep in sync with `Category` in tests/support/testMeta.ts. */
const CATEGORY_TAXONOMY = [
    "positive", "negative", "boundary", "edge", "functional", "regression",
    "smoke", "integration", "data-validation", "error-handling", "security",
];

const MAX_TEXT_CHARS = 20_000;

const stripAnsi = (s = "") => s.replace(/\u001b\[[0-9;]*m/g, "");

function git(command: string): string | undefined {
    try {
        return execSync(`git ${command}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || undefined;
    } catch {
        return undefined;
    }
}

class DashboardReporter implements Reporter {
    private config!: FullConfig;
    private suite!: Suite;
    private startTime = new Date();
    private assetsDir = "";
    private runStatus: FullResult["status"] = "passed";
    private readonly attempts = new Map<string, TestResult[]>();

    constructor(private readonly options: Options = {}) {}

    printsToStdio() {
        return false;
    }

    onBegin(config: FullConfig, suite: Suite) {
        this.config = config;
        this.suite = suite;
        this.startTime = new Date();
    }

    onTestEnd(test: TestCase, result: TestResult) {
        const list = this.attempts.get(test.id) ?? [];
        list.push(result);
        this.attempts.set(test.id, list);
    }

    async onEnd(result: FullResult) {
        const rootDir = this.config.configFile ? path.dirname(this.config.configFile) : process.cwd();
        const outputFile = path.resolve(rootDir, this.options.outputFile ?? "dashboard-report/index.html");
        const outputDir = path.dirname(outputFile);
        fs.mkdirSync(outputDir, { recursive: true });
        // Screenshots, videos and traces are COPIED next to the dashboard (test-results/ is wiped by
        // the next run), so the report folder is self-contained and can be archived or shared as is.
        this.assetsDir = path.join(outputDir, "assets");
        fs.rmSync(this.assetsDir, { recursive: true, force: true });
        fs.mkdirSync(this.assetsDir, { recursive: true });

        this.runStatus = result.status;
        const tests = this.suite.allTests().map(test => this.describeTest(test, rootDir, outputDir));
        const requirements = this.loadRequirements(rootDir, tests);
        const testSets = this.buildTestSets(tests);
        const metrics = computeMetrics(tests, requirements, testSets);
        const quality = assessQuality(tests, requirements, result.status, metrics);
        const projects = [...new Set(tests.map(t => t.project))];

        // History: previous runs + this one. Written before rendering so the report includes this run.
        const historyFile = path.resolve(rootDir, this.options.historyFile ?? "test-history/history.json");
        const thisRun: HistoryRun = {
            startTime: this.startTime.toISOString(),
            durationMs: result.duration,
            commit: git("rev-parse --short HEAD") ?? null,
            projects,
            executionStatus: quality.execution.status,
            releaseReadiness: quality.release.status,
            metrics,
            results: Object.fromEntries(tests.map(t => [t.key, t.status])),
        };
        const history = tests.length ? recordRun(historyFile, thisRun, this.options.historyLimit ?? 30) : readHistory(historyFile);

        const data = {
            title: this.options.title ?? "Test Execution Dashboard",
            run: {
                status: result.status,
                startTime: this.startTime.toISOString(),
                durationMs: result.duration,
            },
            environment: {
                playwright: this.config.version,
                node: process.version,
                os: `${os.type()} ${os.release()} (${os.arch()})`,
                // Projects that actually ran (e.g. --project=chromium), not every project in the config.
                projects,
                baseURL: this.config.projects[0]?.use?.baseURL,
                workers: this.config.workers,
                retries: this.config.projects[0]?.retries ?? 0,
                ci: !!process.env.CI,
                branch: git("rev-parse --abbrev-ref HEAD"),
                commit: git("rev-parse --short HEAD"),
                uncommittedChanges: !!git("status --porcelain"),
            },
            categoryTaxonomy: CATEGORY_TAXONOMY,
            metrics,
            quality,
            // Trends only compare runs with the same project set (an API-only run is not comparable to a full run).
            history: history.filter(h => h.projects.slice().sort().join() === projects.slice().sort().join()),
            historyTotal: history.length,
            requirements,
            plan: TEST_PLAN,
            testSets,
            tests,
            playwrightReportHref: this.playwrightReportHref(rootDir, outputDir),
        };

        const templatePath = path.join(__dirname, "template.html");
        const json = JSON.stringify(data).replace(/</g, "\\u003c");
        const html = fs.readFileSync(templatePath, "utf8").replace("/*__REPORT_DATA__*/null", () => json);
        fs.writeFileSync(outputFile, html);

        console.log(`\n  Dashboard report: ${path.relative(process.cwd(), outputFile)}\n`);
    }

    private describeTest(test: TestCase, rootDir: string, outputDir: string) {
        const attempts = this.attempts.get(test.id) ?? [];
        const last = attempts.at(-1);
        const annotation = (type: string) => test.annotations.find(a => a.type === type)?.description;
        const status = this.statusOf(test, last);
        const fromAttempts = (type: string) =>
            attempts.flatMap(a => a.annotations ?? []).find(an => an.type === type)?.description;
        const firstFailure = attempts.find(a => a.status === "failed" || a.status === "timedOut");
        const error = (last?.status === "passed" ? firstFailure : last)?.errors[0];
        // Runtime classification added by the fixture (tests/fixtures.ts) on any failed attempt.
        const runtime = (type: string) => attempts.flatMap((a, i) =>
            (a.annotations ?? [])
                .filter(an => an.type === type)
                .map(an => `${attempts.length > 1 ? `Attempt ${i + 1}: ` : ""}${an.description}`));
        const environmentIssues = runtime("environment-issue");
        const project = test.parent.project()?.name ?? "";
        const id = annotation("test-id") ?? null;
        // Unique per test × browser: the same test case runs once per browser project.
        const key = `${project}-${id ?? test.id}`.replace(/[^A-Za-z0-9_-]/g, "_");
        const knownIssue = test.expectedStatus === "failed"
            ? (annotation("fail") ?? "Marked as expected to fail")
            : null;

        return {
            id,
            key,
            title: test.titlePath().slice(3).join(" › "),
            file: path.relative(rootDir, test.location.file),
            line: test.location.line,
            project,
            requirement: annotation("requirement") ?? null,
            scope: annotation("scope") ?? null,
            relatedTo: annotation("related-to") ?? null,
            knownIssue,
            environmentIssues,
            // Recorded at run time by the framework (tests/support): healing, API resilience, contract drift.
            selfHeals: runtime("self-heal"),
            aiSuggestions: runtime("ai-heal-suggestion"),
            apiRetries: runtime("api-retry"),
            schemaDrift: runtime("schema-drift"),
            schemaBaselineMissing: runtime("schema-baseline-missing"),
            module: annotation("module") ?? null,
            priority: annotation("priority") ?? null,
            // Severity of a known defect (tests/support/knownDefect.ts); falls back to priority in the quality rules.
            severity: annotation("severity") ?? fromAttempts("severity") ?? null,
            defectId: annotation("defect-id") ?? fromAttempts("defect-id") ?? null,
            preconditions: annotation("preconditions") ?? null,
            testData: annotation("test-data") ?? null,
            expected: annotation("expected") ?? null,
            tags: test.tags.map(t => t.replace(/^@/, "")),
            status,
            durationMs: last?.duration ?? 0,
            attempts: attempts.length,
            startTime: last?.startTime?.toISOString() ?? null,
            actual: test.expectedStatus === "failed" && last?.status === "passed"
                ? "Expected to fail (known defect) but PASSED: the defect may be fixed; verify and remove test.fail()"
                : this.actualResult(status, last, attempts, error?.message),
            error: error
                ? {
                    message: stripAnsi(error.message ?? error.value ?? ""),
                    snippet: stripAnsi(error.snippet ?? ""),
                    location: error.location
                        ? `${path.relative(rootDir, error.location.file)}:${error.location.line}`
                        : null,
                }
                : null,
            steps: last ? this.describeSteps(last.steps) : [],
            evidence: this.describeEvidence(attempts, outputDir, key),
        };
    }

    private statusOf(test: TestCase, last?: TestResult): Status {
        const annotations = [...test.annotations, ...(last?.annotations ?? [])];
        const notExecuted = !last || last.status === "skipped";
        if (notExecuted && annotations.some(a => a.type === "fixme")) return "pending";
        if (notExecuted && annotations.some(a => a.type === "skip" && /^blocked\b/i.test(a.description ?? ""))) return "blocked";
        if (!last) return this.runStatus === "interrupted" || this.runStatus === "timedout" ? "blocked" : "not run";
        if (test.expectedStatus === "failed") {
            return test.outcome() === "expected" ? "known defect" : "failed";
        }
        switch (test.outcome()) {
            case "flaky": return "flaky";
            case "skipped": return "skipped";
            case "unexpected": return "failed";
            default: return last.status === "skipped" ? "skipped" : "passed";
        }
    }

    private countAssertions(steps: TestStep[]): number {
        return steps.reduce((n, s) => n + (s.category === "expect" ? 1 : 0) + this.countAssertions(s.steps), 0);
    }

    /**
     * One-line summary of an assertion failure: the matcher line plus the expected/received
     * values (or diff lines), e.g. `toEqual failed · - "Sarees" · + "Saree"`.
     */
    private summariseError(message: string): string {
        const lines = stripAnsi(message).split("\n");
        const headline = (lines.find(l => l.trim()) ?? "Unknown error").replace(/^Error:\s*/, "");
        const details = lines
            .filter(l => /^(Expected|Received)\b[^:]*:/.test(l) || /^[-+]\s{3}\S/.test(l))
            .map(l => l.trim().replace(/\s+/g, " ").replace(/,$/, ""))
            .slice(0, 6);
        const summary = details.length ? `${headline} · ${details.join(" · ")}` : headline;
        return summary.length > 300 ? `${summary.slice(0, 297)}...` : summary;
    }

    private actualResult(status: Status, last: TestResult | undefined, attempts: TestResult[], errorMessage?: string) {
        const firstLine = this.summariseError(errorMessage ?? "");
        switch (status) {
            case "passed": {
                const n = last ? this.countAssertions(last.steps) : 0;
                return n > 0 ? `As expected: all ${n} assertions passed` : "Completed without errors";
            }
            case "flaky":
                return `Passed on attempt ${attempts.length} after failing earlier: ${firstLine}`;
            case "failed":
                return last?.status === "timedOut" ? `Timed out: ${firstLine}` : firstLine;
            case "known defect":
                return `Defect reproduced: ${firstLine}`;
            case "skipped":
                return "Not executed (skipped)";
            case "pending":
                return "Not executed: pending (test.fixme)";
            case "blocked":
                return "Not executed: blocked";
            default:
                return "Not executed";
        }
    }

    /** Top-level steps a reader cares about: test.step blocks, API calls and assertions. */
    private describeSteps(steps: TestStep[]): { title: string; category: string; durationMs: number; failed: boolean; assertions: number }[] {
        return steps
            .filter(s => ["test.step", "pw:api", "expect"].includes(s.category))
            .map(s => ({
                title: s.title,
                category: s.category,
                durationMs: s.duration,
                failed: !!s.error,
                assertions: (s.category === "expect" ? 1 : 0) + this.countAssertions(s.steps),
            }));
    }

    private describeEvidence(attempts: TestResult[], outputDir: string, key: string) {
        type Kind = "image" | "video" | "text" | "link";
        const evidence: { name: string; kind: Kind; attempt: number; contentType: string; content: string }[] = [];
        attempts.forEach((attempt, index) => {
            for (const a of attempt.attachments) {
                const item = { name: a.name, attempt: index + 1, contentType: a.contentType };
                if (a.body && (a.contentType.startsWith("text/") || a.contentType.includes("json"))) {
                    evidence.push({ ...item, kind: "text", content: a.body.toString("utf8").slice(0, MAX_TEXT_CHARS) });
                } else if (a.path && fs.existsSync(a.path)) {
                    const kind: Kind = a.contentType.startsWith("image/") ? "image" : a.contentType.startsWith("video/") ? "video" : "link";
                    evidence.push({ ...item, kind, content: this.copyAsset(a.path, key, index + 1, outputDir) });
                }
            }
        });
        return evidence;
    }

    /** Copies an attachment file into dashboard-report/assets/<test>/ and returns its relative URL. */
    private copyAsset(file: string, key: string, attempt: number, outputDir: string): string {
        const dir = path.join(this.assetsDir, key);
        fs.mkdirSync(dir, { recursive: true });
        let target = path.join(dir, `attempt${attempt}-${path.basename(file)}`);
        for (let n = 2; fs.existsSync(target); n++) target = path.join(dir, `attempt${attempt}-${n}-${path.basename(file)}`);
        fs.copyFileSync(file, target);
        return path.relative(outputDir, target).split(path.sep).join("/");
    }

    /** Parses "## <id>" sections of REQUIREMENTS.md and links each to the tests that trace to it. */
    /**
     * Groups test cases into the test sets defined in tests/plan/testPlan.ts. A test case (one test ID)
     * appears once per set, with one run per browser/project it executed on.
     */
    private buildTestSets(tests: ReturnType<DashboardReporter["describeTest"]>[]) {
        const setOf = (t: (typeof tests)[number]) =>
            TEST_SETS.find(s => s.file === t.file && (!s.ids || s.ids.test(t.id ?? "")));
        const sets = [...TEST_SETS.map(s => ({ ...s, ids: undefined })), {
            id: "TS-00", name: "Unassigned tests", file: "", technique: "",
            objective: "Tests that do not belong to any test set in tests/plan/testPlan.ts: assign them.",
        }];
        return sets.map(set => {
            const members = tests
                .filter(t => (setOf(t)?.id ?? "TS-00") === set.id)
                .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
            const byId = new Map<string, typeof members>();
            for (const t of members) {
                const key = t.id ?? t.title;
                byId.set(key, [...(byId.get(key) ?? []), t]);
            }
            const cases = [...byId.values()].map(runs => {
                const t = runs[0];
                const scripted = runs.find(r => r.steps.some(s => s.category === "test.step")) ?? t;
                const hasTestSteps = scripted.steps.some(s => s.category === "test.step");
                return {
                    id: t.id, title: t.title, requirement: t.requirement, relatedTo: t.relatedTo, scope: t.scope,
                    module: t.module, priority: t.priority, preconditions: t.preconditions, testData: t.testData,
                    expected: t.expected, knownIssue: t.knownIssue,
                    layer: ["api", "ui", "framework"].find(l => t.tags.includes(l)) ?? "",
                    categories: t.tags.filter(g => CATEGORY_TAXONOMY.includes(g)),
                    stepsKind: hasTestSteps ? "steps" : "recorded",
                    steps: scripted.steps
                        .filter(s => !hasTestSteps || s.category === "test.step")
                        .map(s => s.title),
                    runs: runs.map(r => ({ project: r.project, key: r.key, status: r.status, durationMs: r.durationMs, actual: r.actual })),
                };
            });
            return { id: set.id, name: set.name, objective: set.objective, technique: set.technique, file: set.file, cases };
        }).filter(set => set.cases.length || set.id !== "TS-00");
    }

    private loadRequirements(rootDir: string, tests: ReturnType<DashboardReporter["describeTest"]>[]) {
        const file = path.resolve(rootDir, this.options.requirementsFile ?? "REQUIREMENTS.md");
        const sections: { id: string; text: string }[] = [];
        if (fs.existsSync(file)) {
            const parts = fs.readFileSync(file, "utf8").split(/^##\s+(.+)$/m);
            for (let i = 1; i < parts.length; i += 2) {
                sections.push({ id: parts[i].trim(), text: parts[i + 1].trim() });
            }
        }
        // Include any requirement IDs referenced by tests but missing from the file, so nothing is hidden.
        for (const t of tests) {
            if (t.requirement && !sections.some(s => s.id === t.requirement)) {
                sections.push({ id: t.requirement, text: "(not found in requirements file)" });
            }
        }
        return sections.map(s => {
            const linked = tests.filter(t => t.requirement === s.id);
            const statuses = linked.map(t => t.status);
            const coverage =
                linked.length === 0 ? "not covered"
                    : statuses.includes("failed") || statuses.includes("known defect") ? "failing"
                        : statuses.every(st => st === "passed" || st === "flaky") ? (statuses.includes("flaky") ? "flaky" : "passing")
                            : "partially executed";
            // A test case runs once per browser: list each ID once, coverage counts every browser run.
            return { ...s, testIds: [...new Set(linked.map(t => t.id ?? t.title))], coverage };
        });
    }

    private playwrightReportHref(rootDir: string, outputDir: string): string | null {
        const html = this.config.reporter.find(([name]) => name === "html");
        if (!html) return null;
        const folder = (html[1] as { outputFolder?: string } | undefined)?.outputFolder ?? "playwright-report";
        return path.relative(outputDir, path.resolve(rootDir, folder, "index.html")).split(path.sep).join("/");
    }
}

export default DashboardReporter;
