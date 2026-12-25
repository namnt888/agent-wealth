/** Finance OS - Person Debt Sheet: spreadsheet UI menu (onOpen/format/push-manual).
 * Deployed with Code.js + FinanceCommon.js + other people/*.js in one Apps Script project. */

// ---------------------------------------------------------------------------
// UI Menu — runs when spreadsheet opens
// ---------------------------------------------------------------------------

function onOpen() {
  // Hide Default tab if it exists
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var defaultSheet = ss.getSheetByName('Default');
  if (defaultSheet && ss.getSheets().length > 1) {
    defaultSheet.hideSheet();
  }

  var ui = SpreadsheetApp.getUi();
  // v23+: "Pull Reconcile to DB" removed — recon reconcile is now part of the
  // app's single 2-way Sync button (pull-first convergence, M3-S21).
  ui.createMenu('Flow')
    .addItem('Push Manual Rows to DB', 'pushManualToDB')
    .addItem('Format & Sort', 'formatAndSortSheet')
    .addToUi();
}

/**
 * Flow Logs — lightweight diagnostic trail written to a "Flow Logs" tab.
 * Loaded by doGet?action=fetch_logs (last 50 entries, newest first) so an
 * operator/agent can read flow failures remotely without screen sharing.
 * Row: [ISO timestamp, action, status, detail (truncated 400 chars, single line)]
 */

/**
 * Flow Logs — lightweight diagnostic trail written to a "Flow Logs" tab.
 * Loaded by doGet?action=fetch_logs (last 50 entries, newest first) so an
 * operator/agent can read flow failures remotely without screen sharing.
 * Row: [ISO timestamp, action, status, detail (truncated 400 chars, single line)]
 */

function formatAndSortSheet() {
  try {
    var sheet = SpreadsheetApp.getActiveSheet();

    // Ensure current layout (migrate + headers + widths + summary + hidden cols)
    ensureSetup(sheet);

  // STEP 1: Clean blank/duplicate rows (data block only, preserve N:P + manual rows w/o ID)
  var lastDataRow = getLastDetailRow(sheet);
  var cleaned = 0;

  if (lastDataRow >= 2) {
    var readCount = lastDataRow - 1;
    var rows = readDataRows(sheet, readCount);
    var kept = [];
    var seenIds = {};

    for (var i = 0; i < rows.length; i++) {
      var id = rows[i].main[0];
      var notes = rows[i].main[4];  // E: Notes
      var amount = rows[i].main[5]; // F: Amount

      if (!id || id === '') { kept.push(rows[i]); continue; } // manual row → keep

      // Blank DB row: ID exists but Notes AND Amount empty
      if ((!notes || notes === '') && (!amount || amount === 0)) { cleaned++; continue; }

      // Duplicate IDs (keep first)
      if (seenIds[id]) { cleaned++; continue; }
      seenIds[id] = true;
      kept.push(rows[i]);
    }

    // Rewrite the data block from the kept rows
    sheet.getRange(2, 1, readCount, DATA_MAIN_COLS).clearContent();
    sheet.getRange(2, COL_SRC, readCount, 2).clearContent();
    if (kept.length > 0) writeDataRows(sheet, kept);

    lastDataRow = getLastDetailRow(sheet);
  }

  if (lastDataRow < 2) {
    SpreadsheetApp.getActive().toast('No data rows to format.', 'Flow', 5);
    return;
  }

  // STEP 2: Keep helper cols hidden, K/L/M visible
  try { sheet.hideColumns(1); } catch (e) {}
  try { sheet.hideColumns(COL_SRC); } catch (e) {}
  try { sheet.hideColumns(COL_SORTKEY); } catch (e) {}
  try { sheet.showColumns(11, 3); } catch (e) {}

  // STEP 3: Sort by Date (C) then [SMART SORT] SortKey (Q), then re-apply array formulas
  sortDataRows(sheet);
  applyArrayFormulas(sheet);

  // STEP 4: Borders + font for detail block A:K
  lastDataRow = getLastDetailRow(sheet);
  for (var r = 2; r <= lastDataRow; r++) {
    sheet.getRange(r, 1, 1, DATA_MAIN_COLS)
      .setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID)
      .setFontSize(12);
  }

  // STEP 5: Auto-resize columns E (Notes) and G (% Back)
  sheet.autoResizeColumn(5);
  sheet.autoResizeColumn(7);

  // Apply formatting to summary table (borders M2:O7, numbers O2:O5)
  applyAllFormatting(sheet);

  var msg = 'Formatted & sorted by date.';
  if (cleaned > 0) msg += ' Cleaned ' + cleaned + ' blank rows.';
  SpreadsheetApp.getActive().toast(msg, 'Flow', 5);
  } catch (e) {
    SpreadsheetApp.getActive().toast('Format failed: ' + e.message, 'Flow', 10);
  }
}

function pushManualToDB() {
  var sheet = SpreadsheetApp.getActiveSheet();
  var tabName = sheet.getName();

  // Extract cycle from tab name
  var cycleMatch = tabName.match(/(\d{4}-\d{2})/);
  if (!cycleMatch) {
    SpreadsheetApp.getActive().toast('Error: Tab name must contain YYYY-MM format', 'Flow', 5);
    return;
  }
  var cycle = cycleMatch[1];

  // Use getLastDetailRow (B..K) so manual rows without an ID at the bottom are read
  var lastDataRow = getLastDetailRow(sheet);
  if (lastDataRow < 2) {
    SpreadsheetApp.getActive().toast('No data rows found.', 'Flow', 5);
    return;
  }

  var data = sheet.getRange(2, 1, lastDataRow - 1, DATA_MAIN_COLS).getValues();
  var manualRows = [];
  var totalIn = 0;
  var totalOut = 0;
  var inCount = 0;
  var outCount = 0;

  for (var i = 0; i < data.length; i++) {
    var id = data[i][0];
    var type = data[i][1];
    var amount = data[i][5];

    // Only rows with empty ID AND has a Type value (In/Out)
    if ((!id || id === '') && (type === 'In' || type === 'Out')) {
      manualRows.push({ row: i + 2, type: type, amount: amount });
      if (type === 'In') {
        totalIn += amount;
        inCount++;
      } else {
        totalOut += amount;
        outCount++;
      }
    }
  }

  if (manualRows.length === 0) {
    SpreadsheetApp.getActive().toast('No manual rows found.', 'Flow', 5);
    return;
  }

  // Format + mark rows as synced
  for (var j = 0; j < manualRows.length; j++) {
    var r = manualRows[j].row;
    var rowRange = sheet.getRange(r, 1, 1, 11);

    rowRange.setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
    rowRange.setFontSize(12);

    sheet.getRange(r, 1).setValue('synced-lump-sum');
  }

  // Build summary notes
  var summaryParts = [];
  if (totalIn > 0) summaryParts.push(inCount + ' In: ' + totalIn.toLocaleString());
  if (totalOut > 0) summaryParts.push(outCount + ' Out: ' + totalOut.toLocaleString());
  var summaryNotes = 'Lump sum ' + cycle + ' [' + summaryParts.join(', ') + '] - manual';

  // Call lump-sum API
  var apiUrl = 'https://your-app.vercel.app/api/transactions/lump-sum';

  if (totalIn > 0) {
    try {
      UrlFetchApp.fetch(apiUrl, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ cycle: cycle, amount: totalIn, type: 'income', notes: summaryNotes })
      });
    } catch (e) {
      SpreadsheetApp.getActive().toast('API Error (In): ' + e.message, 'Flow', 5);
      return;
    }
  }

  if (totalOut > 0) {
    try {
      UrlFetchApp.fetch(apiUrl, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ cycle: cycle, amount: totalOut, type: 'expense', notes: summaryNotes })
      });
    } catch (e) {
      SpreadsheetApp.getActive().toast('API Error (Out): ' + e.message, 'Flow', 5);
      return;
    }
  }

  SpreadsheetApp.getActive().toast(
    'Done! ' + manualRows.length + ' rows | In: ' + totalIn.toLocaleString() + ' | Out: ' + totalOut.toLocaleString() + ' | ' + cycle,
    'Flow', 5
  );
}

/**
 * Full sync YEAR mode: all transactions of the year go into a single sheet.
 * Creates or reuses sheet named by the year (e.g. "2026").
 */
