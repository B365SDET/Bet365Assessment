import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import * as path from "path";
import type { z } from "zod";

/** SQL that creates and seeds the test-data database (reviewable in code review, unlike a binary .db). */
export const TEST_DATA_SEED = path.join(__dirname, "..", "..", "data", "seed.sql");

let db: DatabaseSync | undefined;

/**
 * Test-data database (SQLite, built into Node - no server or native dependency):
 *  - default: an in-memory database created from tests/data/seed.sql;
 *  - TEST_DATA_DB=/path/to/file.db: read from an existing SQLite file instead (e.g. a shared data set).
 */
function database(): DatabaseSync {
    if (db) return db;
    const file = process.env.TEST_DATA_DB;
    if (file) {
        db = new DatabaseSync(file, { readOnly: true });
    } else {
        db = new DatabaseSync(":memory:");
        db.exec(fs.readFileSync(TEST_DATA_SEED, "utf8"));
    }
    return db;
}

/** Runs a read query (with bound parameters, never string concatenation) and validates each row. */
export function queryTestData<S extends z.ZodTypeAny>(sql: string, schema: S, ...params: Array<string | number>): Array<z.infer<S>> {
    return database().prepare(sql).all(...params).map((row, i) => {
        const parsed = schema.safeParse({ ...row });
        if (!parsed.success) throw new Error(`Test-data query row ${i + 1}: ${parsed.error.message}`);
        return parsed.data;
    });
}
