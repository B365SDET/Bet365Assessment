import { test } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

/**
 * API schema-drift detection ("self-healing" for API tests, in the honest sense: it never makes a
 * failing test pass; it tells you WHAT changed in a response contract so a broken test is fixed fast).
 *
 * A response body is flattened into a path → type map, e.g.
 *   { "responseCode": ["number"], "products[].id": ["number"], "products[].category.category": ["string"] }
 * and compared against a committed baseline in tests/api/schemas/<name>.json.
 *
 *  - Record / refresh baselines:  UPDATE_SCHEMAS=1 npx playwright test tests/api --workers=1
 *    (merges with the existing baseline: a type seen in either run stays allowed, e.g. "string|null").
 *  - Strict mode:                 SCHEMA_DRIFT=fail  makes drift fail the test (default: report only).
 *
 * Drift is reported as a `schema-drift` annotation + JSON attachment and shown in the dashboard.
 */

export type Shape = Record<string, string[]>;

export interface DriftReport {
    added: string[];
    removed: string[];
    typeChanged: { path: string; expected: string[]; actual: string[] }[];
    /** Heuristic: a removed and an added field with the same parent and type are probably a rename. */
    possibleRenames: { from: string; to: string }[];
}

export const SCHEMA_DIR = path.join(__dirname, "..", "api", "schemas");
const EMPTY_ARRAY = "array(empty)";

function typeOf(value: unknown): string {
    if (value === null) return "null";
    if (Array.isArray(value)) return value.length ? "array" : EMPTY_ARRAY;
    return typeof value;
}

function add(shape: Shape, p: string, t: string) {
    const types = (shape[p] ??= []);
    if (!types.includes(t)) types.push(t);
}

/** Flattens a JSON value into a path → sorted types map. Array elements are merged under `path[]`. */
export function inferShape(value: unknown, prefix = "", shape: Shape = {}): Shape {
    const t = typeOf(value);
    if (prefix) add(shape, prefix, t);
    if (Array.isArray(value)) {
        for (const item of value) inferShape(item, `${prefix}[]`, shape);
    } else if (t === "object") {
        for (const [k, v] of Object.entries(value as object)) inferShape(v, prefix ? `${prefix}.${k}` : k, shape);
    }
    for (const types of Object.values(shape)) types.sort();
    return shape;
}

export function mergeShapes(a: Shape, b: Shape): Shape {
    const out: Shape = JSON.parse(JSON.stringify(a));
    for (const [p, types] of Object.entries(b)) for (const t of types) add(out, p, t);
    for (const types of Object.values(out)) types.sort();
    return out;
}

const parentOf = (p: string) => p.replace(/(\.[^.[\]]+|\[\])$/, "");
const leafOf = (p: string) => p.slice(parentOf(p).length).replace(/^\./, "");

/** Compares an actual shape against a baseline. Pure function: unit-tested in tests/framework. */
export function compareShapes(baseline: Shape, actual: Shape): DriftReport {
    // An array that is empty in this response says nothing about its elements: don't flag them removed.
    const emptyArrays = Object.entries(actual)
        .filter(([, types]) => types.length === 1 && types[0] === EMPTY_ARRAY)
        .map(([p]) => `${p}[]`);
    const unobservable = (p: string) => emptyArrays.some(prefix => p === prefix || p.startsWith(`${prefix}.`) || p.startsWith(`${prefix}[]`));
    const normalise = (types: string[]) => types.map(t => (t === EMPTY_ARRAY ? "array" : t));

    const removed = Object.keys(baseline).filter(p => !(p in actual) && !unobservable(p));
    const added = Object.keys(actual).filter(p => !(p in baseline));
    const typeChanged = Object.keys(actual)
        .filter(p => p in baseline)
        .map(p => ({ path: p, expected: baseline[p], actual: actual[p] }))
        .filter(({ expected, actual: types }) => {
            const allowed = new Set(normalise(expected));
            return normalise(types).some(t => !allowed.has(t));
        });

    const possibleRenames: DriftReport["possibleRenames"] = [];
    const unmatchedAdded = new Set(added);
    for (const from of removed) {
        const to = [...unmatchedAdded].find(
            a => parentOf(a) === parentOf(from) && leafOf(a) !== leafOf(from) &&
                normalise(actual[a]).join() === normalise(baseline[from]).join(),
        );
        if (to) {
            possibleRenames.push({ from, to });
            unmatchedAdded.delete(to);
        }
    }
    return { added, removed, typeChanged, possibleRenames };
}

export const hasDrift = (r: DriftReport) => r.added.length + r.removed.length + r.typeChanged.length > 0;

export function describeDrift(r: DriftReport): string {
    const parts: string[] = [];
    // Renamed fields are listed once, as renames (the report arrays still hold every removed/added path).
    const removed = r.removed.filter(p => !r.possibleRenames.some(x => x.from === p));
    const added = r.added.filter(p => !r.possibleRenames.some(x => x.to === p));
    if (r.possibleRenames.length) parts.push(`possible rename: ${r.possibleRenames.map(x => `${x.from} → ${x.to}`).join(", ")}`);
    if (removed.length) parts.push(`removed: ${removed.join(", ")}`);
    if (added.length) parts.push(`added: ${added.join(", ")}`);
    if (r.typeChanged.length) parts.push(`type changed: ${r.typeChanged.map(x => `${x.path} ${x.expected.join("|")} → ${x.actual.join("|")}`).join(", ")}`);
    return parts.join("; ");
}

/**
 * Checks a parsed response body against the named baseline, recording the outcome on the current test.
 * Called by the API client when a request passes `schema: "<name>"`.
 */
export async function checkSchemaDrift(name: string, body: unknown): Promise<DriftReport | null> {
    const file = path.join(SCHEMA_DIR, `${name}.json`);
    const actual = inferShape(body);
    const info = test.info();

    if (process.env.UPDATE_SCHEMAS === "1") {
        const existing: Shape = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
        fs.mkdirSync(SCHEMA_DIR, { recursive: true });
        const merged = mergeShapes(existing, actual);
        const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
        fs.writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
        return null;
    }

    if (!fs.existsSync(file)) {
        info.annotations.push({
            type: "schema-baseline-missing",
            description: `No schema baseline "${name}"; record one with UPDATE_SCHEMAS=1 (tests/api/schemas/${name}.json)`,
        });
        return null;
    }

    const report = compareShapes(JSON.parse(fs.readFileSync(file, "utf8")), actual);
    if (hasDrift(report)) {
        const description = `${name}: ${describeDrift(report)}`;
        info.annotations.push({ type: "schema-drift", description });
        await info.attach(`schema-drift: ${name}`, { contentType: "application/json", body: JSON.stringify(report, null, 2) });
        console.warn(`[schema-drift] ${description}`);
        if (process.env.SCHEMA_DRIFT === "fail") throw new Error(`Schema drift detected for ${description}`);
    }
    return report;
}
