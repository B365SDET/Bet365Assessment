import { execFileSync } from "child_process";
import * as path from "path";
import type { z } from "zod";

/** Workbook holding data-driven test cases; open and edit it in Excel / Numbers / LibreOffice. */
export const TEST_DATA_WORKBOOK = path.join(__dirname, "..", "..", "data", "testData.xlsx");

/**
 * Reads a worksheet (header row = column names) and validates every row against a zod schema, so
 * a typo in the spreadsheet fails fast with the sheet and row number instead of producing odd tests.
 * Synchronous on purpose: Playwright must know the rows while it collects tests.
 */
export function readExcelSheet<S extends z.ZodTypeAny>(
    sheet: string,
    schema: S,
    file = TEST_DATA_WORKBOOK,
): Array<z.infer<S> & { _row: number }> {
    const output = execFileSync(process.execPath, [path.join(__dirname, "readWorkbook.cjs"), file, sheet], {
        encoding: "utf8",
    });
    return (JSON.parse(output) as Array<Record<string, unknown> & { _row: number }>).map(record => {
        const parsed = schema.safeParse(record);
        if (!parsed.success) {
            throw new Error(`${path.basename(file)} › ${sheet} row ${record._row}: ${parsed.error.message}`);
        }
        return { ...(parsed.data as object), _row: record._row } as z.infer<S> & { _row: number };
    });
}
