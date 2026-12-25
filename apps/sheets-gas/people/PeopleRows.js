/** Finance OS - Person Debt Sheet: data-block read/write, sort, row lookup and formatting.
 * Deployed with Code.js + FinanceCommon.js + other people/*.js in one Apps Script project. */

/** Read data rows into { main:[A..K], src, sortKey } objects. */

function readDataRows(sheet, numRows) {
  if (numRows < 1) return [];
  var main = sheet.getRange(2, 1, numRows, DATA_MAIN_COLS).getValues();
  var extra = sheet.getRange(2, COL_SRC, numRows, 2).getValues(); // P, Q
  var rows = [];
  for (var i = 0; i < numRows; i++) {
    rows.push({ main: main[i], src: extra[i][0], sortKey: extra[i][1] });
  }
  return rows;
}

function clearWritableDataRows(sheet, startRow, numRows, clearFormats) {
  var ranges = [[1, 3], [5, 4], [11, 1]];
  for (var i = 0; i < ranges.length; i++) {
    var range = sheet.getRange(startRow, ranges[i][0], numRows, ranges[i][1]);
    range.clearContent();
    if (clearFormats) range.clearFormat();
  }
}

function writeMainRows(sheet, startRow, mainRows) {
  if (!mainRows || mainRows.length === 0) return;
  sheet.getRange(startRow, 1, mainRows.length, 3).setValues(mainRows.map(function(row) { return row.slice(0, 3); }));
  sheet.getRange(startRow, 5, mainRows.length, 4).setValues(mainRows.map(function(row) { return row.slice(4, 8); }));
  sheet.getRange(startRow, 11, mainRows.length, 1).setValues(mainRows.map(function(row) { return [row[10]]; }));
}

/** Write only data-owned columns; D, I, and J are reserved for array formulas. */

/** Write only data-owned columns; D, I, and J are reserved for array formulas. */

function writeDataRows(sheet, rows) {
  if (!rows || rows.length === 0) return;
  var main = rows.map(function (r) { return r.main; });
  var extra = rows.map(function (r) { return [r.src, r.sortKey]; });
  writeMainRows(sheet, 2, main);
  sheet.getRange(2, COL_SRC, rows.length, 2).setValues(extra);
}

/** Comparable value for the Date column (handles Date objects and "dd-MM" strings). */

/** Comparable value for the Date column (handles Date objects and "dd-MM" strings). */

function dateSortValue(v) {
  if (v instanceof Date) return (v.getMonth() + 1) * 100 + v.getDate();
  var s = String(v == null ? "" : v).trim();
  var m = s.match(/^(\d{1,2})-(\d{1,2})$/);
  if (m) return parseInt(m[2], 10) * 100 + parseInt(m[1], 10);
  return s ? 500000 : 9999999;
}

/** Manual sort of the whole data block by Date (C) then SortKey (Q), preserving both ranges. */

/** Manual sort of the whole data block by Date (C) then SortKey (Q), preserving both ranges. */

function sortDataRows(sheet) {
  var last = getLastDetailRow(sheet);
  if (last < 3) return;
  var rows = readDataRows(sheet, last - 1);
  rows.sort(function (a, b) {
    var da = dateSortValue(a.main[2]);
    var db = dateSortValue(b.main[2]);
    if (da !== db) return da < db ? -1 : 1;
    var ka = Number(a.sortKey);
    var kb = Number(b.sortKey);
    if (isNaN(ka)) ka = parseSortKey(a.main[4]);
    if (isNaN(kb)) kb = parseSortKey(b.main[4]);
    return ka - kb;
  });
  writeDataRows(sheet, rows);
}

function findRowById(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) return i + 2;
  }
  return -1;
}

function getNextDataRow(sheet) {
  var lastRow = getLastDetailRow(sheet);
  return lastRow < 2 ? 2 : lastRow + 1;
}

// ---------------------------------------------------------------------------
// Formatting — ALWAYS runs, never skips
// ---------------------------------------------------------------------------

/**
 * Find actual last data row by scanning column A (ignores formatting-only rows)
 */

/**
 * Find actual last data row by scanning column A (ignores formatting-only rows)
 */

function getLastDataRow(sheet) {
  var colA = sheet.getRange("A:A").getValues();
  for (var i = colA.length - 1; i >= 0; i--) {
    if (colA[i][0] !== "" && colA[i][0] !== null) return i + 1;
  }
  return 1;
}

/**
 * Last row that has any content in the detail block B..K.
 * Unlike getLastDataRow (column A only) this also catches manual rows that have
 * no ID yet — so we never clear/overwrite them.
 */

/**
 * Last row that has any content in the detail block B..K.
 * Unlike getLastDataRow (column A only) this also catches manual rows that have
 * no ID yet — so we never clear/overwrite them.
 */

function getLastDetailRow(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 1;
  var vals = sheet.getRange(2, 2, lastRow - 1, DATA_MAIN_COLS - 1).getValues(); // B..K
  for (var r = vals.length - 1; r >= 0; r--) {
    for (var c = 0; c < vals[r].length; c++) {
      if (vals[r][c] !== "" && vals[r][c] !== null) return r + 2;
    }
  }
  return 1;
}

function applyAllFormatting(sheet) {
  var lastDataRow = getLastDetailRow(sheet);
  if (lastDataRow < 2) return;

  var numRows = lastDataRow - 1;

  // Apply borders only (no background color - use conditional formatting instead)
  for (var i = 0; i < numRows; i++) {
    var row = i + 2;
    var rowRange = sheet.getRange(row, 1, 1, 11);
    rowRange.setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID);
    rowRange.setFontSize(12);
  }

  // Summary borders (M2:O7) — all sides + inner lines, black
  sheet.getRange("M2:O7").setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID);
  sheet.getRange("M2:O7").setFontSize(12);
  sheet.getRange("O2:O5").setNumberFormat("#,##0");
  sheet.getRange("M5:O5").setBackground("#fce7f3").setFontWeight("bold");

  // Auto-resize column E (Notes) and G (% Back) to fit content
  sheet.getRange("E2:E1000").setWrap(false);
  sheet.autoResizeColumn(5);
  sheet.autoResizeColumn(7);

  // Apply date format dd-MM to column C
  sheet.getRange("C2:C1000").setNumberFormat("dd-MM");
}

// ---------------------------------------------------------------------------
// Setup — runs EVERY time to ensure headers + summary exist
// ---------------------------------------------------------------------------
