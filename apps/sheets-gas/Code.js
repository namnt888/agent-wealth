/**
 * Finance OS - Apps Script entrypoint (router only).
 * Each Apps Script project gets only its domain's file set:
 *   people targets: Code.js + FinanceCommon.js + people/PeopleSheet.js
 *   bank targets:   Code.js + FinanceCommon.js + bank/BankBatchSheet.js
 *
 * GET entrypoint: health check + cycle stats + recon fetch (doGet below).
 * Person Debt Sheet Sync lives in people/PeopleSheet.js (handleSheetRequest).
 * Bulk Payment / Auto-Pay Batch Sync lives in bank/BankBatchSheet.js (handleBatchSheetRequest).
 * Shared helpers live in FinanceCommon.js.
 */

function routeSheetRequest(e) {
  var payload = JSON.parse(e.postData.contents);

  // Optional shared secret: enforced only when the Script Property is set,
  // so existing deployments without it keep working until configured.
  var expectedSecret = "";
  try {
    expectedSecret = PropertiesService.getScriptProperties().getProperty("SHEET_SHARED_SECRET") || "";
  } catch (secretError) {
    expectedSecret = "";
  }
  if (expectedSecret && String(payload.shared_secret || "") !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: "UNAUTHORIZED" })).setMimeType(ContentService.MimeType.JSON);
  }

  if (payload.type === "BATCH_SYNC") {
    return handleBatchSheetRequest(e);
  }
  return handleSheetRequest(e);
}

function doPost(e) {
  return routeSheetRequest(e);
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : null;
    var cycle = (e && e.parameter && e.parameter.cycle_tag) ? e.parameter.cycle_tag : null;

    if (action === "fetch_recon") {
      if (!cycle) {
        return ContentService.createTextOutput(
          JSON.stringify({ error: "cycle_tag required" })
        ).setMimeType(ContentService.MimeType.JSON);
      }
      var ssRecon = SpreadsheetApp.getActiveSpreadsheet();
      var reconSheet = ssRecon.getSheetByName(cycle);
      var reconRows = [];
      if (reconSheet) {
        // Ensure the sheet is on the new layout (migrates legacy K=Src → K=Recon)
        // and D/Shop formulas point at the shifted Src column before reading Recon.
        ensureSetup(reconSheet);
        applyArrayFormulas(reconSheet);
        var last = getLastDataRow(reconSheet);
        if (last >= 2) {
          var vals = reconSheet.getRange(2, 1, last - 1, 11).getValues(); // A..K
          for (var i2 = 0; i2 < vals.length; i2++) {
            var rid = vals[i2][0];
            if (!rid) continue;
            var rrec = vals[i2][10]; // K: Recon
            reconRows.push({ id: String(rid), recon: rrec === null || rrec === undefined ? "" : String(rrec) });
          }
        }
      }
      return ContentService.createTextOutput(
        JSON.stringify({ status: "ok", cycle_tag: cycle, rows: reconRows })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "fetch_logs") {
      return ContentService.createTextOutput(
        JSON.stringify({ status: "ok", logs: fetchFlowLogs(50) })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "debug_rows") {
      // v22 diagnostic (read-only): first 10 rows — A/C/D(calc)/E/K/P/Q
      if (!cycle) {
        return ContentService.createTextOutput(
          JSON.stringify({ error: "cycle_tag required" })
        ).setMimeType(ContentService.MimeType.JSON);
      }
      var ssDbg = SpreadsheetApp.getActiveSpreadsheet();
      var dbgSheet = ssDbg.getSheetByName(cycle);
      var dbgRows = [];
      if (dbgSheet) {
        ensureSetup(dbgSheet);
        applyArrayFormulas(dbgSheet);
        SpreadsheetApp.flush();
        var lastDbg = getLastDataRow(dbgSheet);
        if (lastDbg >= 2) {
          var nDbg = Math.min(lastDbg - 1, 10);
          var aDbg = dbgSheet.getRange(2, 1, nDbg, 1).getValues();
          var cDbg = dbgSheet.getRange(2, 3, nDbg, 1).getValues();
          var dDbg = dbgSheet.getRange(2, 4, nDbg, 1).getValues();
          var eDbg = dbgSheet.getRange(2, 5, nDbg, 1).getValues();
          var kDbg = dbgSheet.getRange(2, 11, nDbg, 1).getValues();
          var pDbg = dbgSheet.getRange(2, COL_SRC, nDbg, 1).getValues();
          var qDbg = dbgSheet.getRange(2, COL_SORTKEY, nDbg, 1).getValues();
          for (var di = 0; di < nDbg; di++) {
            dbgRows.push({
              row: di + 2,
              id: String(aDbg[di][0] || ""),
              date: String(cDbg[di][0] == null ? "" : cDbg[di][0]).slice(0, 10),
              shop: String(dDbg[di][0] == null ? "" : dDbg[di][0]),
              notes: String(eDbg[di][0] == null ? "" : eDbg[di][0]).slice(0, 40),
              recon: String(kDbg[di][0] == null ? "" : kDbg[di][0]),
              src: String(pDbg[di][0] == null ? "" : pDbg[di][0]),
              sortkey: String(qDbg[di][0] == null ? "" : qDbg[di][0])
            });
          }
        }
      }
      return ContentService.createTextOutput(
        JSON.stringify({ status: "ok", cycle_tag: cycle, rows: dbgRows })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (!cycle) {
      return ContentService.createTextOutput(
        JSON.stringify({ status: 'ok', version: 40, service: 'money-gemini-sheet-sync', features: ['FULL_SYNC', 'FULL_SYNC_YEAR', 'BATCH_SYNC', 'BATCH_PRUNE'] })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(cycle);
    if (!sheet) {
      return ContentService.createTextOutput(
        JSON.stringify({ status: 'ok', cycle_tag: cycle, row_count: 0, tab_exists: false })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var rowCount = sheet.getLastRow();
    return ContentService.createTextOutput(
      JSON.stringify({
        status: 'ok',
        cycle_tag: cycle,
        tab_exists: true,
        row_count: rowCount,
        data_rows: Math.max(0, rowCount - 1)
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
