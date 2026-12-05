import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
import { z } from "zod";
import { readExcelSheet } from "../support/data/excel";
import { queryTestData } from "../support/data/db";
import { meta } from "../support/testMeta";

const fw = (id: string, expected: string, testData: string) => meta({
    id, requirement: null, scope: "additional", relatedTo: "Test framework: data-driven sources",
    module: "Framework › Test data", layer: "framework", categories: ["negative", "data-validation"],
    priority: "Medium", preconditions: "None (local files only)", testData, expected,
});

test("invalid spreadsheet row fails with sheet and row number", fw("TC-FW-13",
    'Reading the sheet throws "<file> › Cases row 3: ..."', "Workbook whose row 3 has expectation 'match'"),
async ({}, testInfo) => {
    const file = testInfo.outputPath("bad.xlsx");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Cases");
    sheet.addRows([["term", "expectation"], ["top", "matches"], ["jeans", "match"]]);
    await workbook.xlsx.writeFile(file);

    const schema = z.object({ term: z.string(), expectation: z.enum(["matches", "none"]) });
    expect(() => readExcelSheet("Cases", schema, file)).toThrow(/bad\.xlsx › Cases row 3/);
    expect(readExcelSheet("Cases", z.object({ term: z.string() }), file)).toHaveLength(2);
});

test("database rows are validated against the schema", fw("TC-FW-14",
    "A query whose rows do not match the schema throws; disabled cases are excluded", "seed.sql"),
() => {
    expect(() => queryTestData("SELECT name FROM products", z.object({ name: z.number() }))).toThrow(/row 1/);
    const enabled = queryTestData("SELECT case_id FROM cart_cases WHERE enabled = ?", z.object({ case_id: z.string() }), 1);
    expect(enabled.map(r => r.case_id)).not.toContain("TC-UI-09");
});
