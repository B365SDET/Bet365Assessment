// Creates tests/data/testData.xlsx (the committed, Excel-editable source of data-driven API cases).
// Only needed to recreate the workbook from scratch: day to day, edit the .xlsx itself.
// Usage: node scripts/create-test-data-workbook.cjs
const ExcelJS = require("exceljs");
const path = require("path");

(async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("SearchProducts");
    sheet.columns = [
        { header: "id", key: "id", width: 12 },
        { header: "term", key: "term", width: 24 },
        { header: "expectation", key: "expectation", width: 14 },
        { header: "minResults", key: "minResults", width: 12 },
        { header: "category", key: "category", width: 12 },
        { header: "notes", key: "notes", width: 60 },
    ];
    sheet.addRows([
        { id: "TC-API-13", term: "top", expectation: "matches", minResults: 1, category: "positive", notes: "Common term: many products" },
        { id: "TC-API-14", term: "jeans", expectation: "matches", minResults: 1, category: "positive", notes: "Matches product names" },
        { id: "TC-API-15", term: "dress", expectation: "matches", minResults: 1, category: "positive", notes: "Matches by category as well as name" },
        { id: "TC-API-16", term: "TOP", expectation: "matches", minResults: 1, category: "edge", notes: "Upper case: search is case-insensitive" },
        { id: "TC-API-17", term: "zzqx-no-such-product", expectation: "none", minResults: 0, category: "negative", notes: "Unknown term returns an empty list" },
    ]);
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.getColumn("expectation").eachCell((cell, row) => {
        if (row > 1) cell.dataValidation = { type: "list", allowBlank: false, formulae: ['"matches,none"'] };
    });
    const file = path.join(__dirname, "..", "tests", "data", "testData.xlsx");
    await workbook.xlsx.writeFile(file);
    console.log(`Wrote ${file}`);
})();
