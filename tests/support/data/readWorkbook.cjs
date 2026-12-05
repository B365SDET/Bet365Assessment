// Reads one worksheet of an .xlsx file and prints its rows as JSON (header row = keys).
// Run as a child process by excel.ts, because Playwright collects tests synchronously and
// exceljs is async-only. Usage: node readWorkbook.cjs <file.xlsx> <sheetName>
const ExcelJS = require("exceljs");

(async () => {
    const [file, sheetName] = process.argv.slice(2);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(file);
    const sheet = workbook.getWorksheet(sheetName);
    if (!sheet) throw new Error(`Worksheet "${sheetName}" not found in ${file}`);

    const cellValue = cell => {
        const v = cell.value;
        if (v && typeof v === "object" && "result" in v) return v.result; // formula
        if (v && typeof v === "object" && "richText" in v) return v.richText.map(t => t.text).join("");
        return v ?? null;
    };
    const headers = sheet.getRow(1).values.slice(1).map(String);
    const rows = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const record = { _row: rowNumber };
        headers.forEach((h, i) => (record[h] = cellValue(row.getCell(i + 1))));
        rows.push(record);
    });
    process.stdout.write(JSON.stringify(rows));
})().catch(error => {
    process.stderr.write(String(error && error.message ? error.message : error));
    process.exit(1);
});
