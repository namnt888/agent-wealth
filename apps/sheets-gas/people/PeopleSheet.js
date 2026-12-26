/** Finance OS - Person Debt Sheet Sync handler (FULL_SYNC / FULL_SYNC_YEAR / INSERT / UPDATE / DELETE).
 * Deployed with Code.js + FinanceCommon.js + other people/*.js in one Apps Script project.
 * Depends on: appendFlowLog (FinanceCommon.js); routed from Code.js routeSheetRequest.
 * Batch (BATCH_SYNC) is routed to bank/BankBatchSheet.js and never reaches this handler. */

function handleSheetRequest(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Server busy" })).setMimeType(ContentService.MimeType.JSON);
  }
  try {
    var payload = JSON.parse(e.postData.contents);
    var action = payload.type;
    var record = payload.record;

    if (action !== "FULL_SYNC" && action !== "FULL_SYNC_YEAR" && (!record || !record.id)) {
      throw new Error("Invalid record data: " + JSON.stringify(payload));
    }

    // v25: log every app-driven sheet op (previously only menu actions were
    // visible, so app Sync attempts looked like "nothing happened").
    var logRows = record && record.records ? record.records.length : (record && record.id ? 1 : 0);
    appendFlowLog('db_sync', 'ok', String(action || '?') + ' sync rows=' + logRows);

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 0. Person settings update (FULL_SYNC without records) → apply bank/QR toggles to ALL cycle tabs + year tabs
    if (action === "FULL_SYNC" && !record.records && record.sheet_show_bank_account !== undefined) {
      var allSheets = ss.getSheets();
      for (var i = 0; i < allSheets.length; i++) {
        var s = allSheets[i];
        var name = s.getName();
        if (name.match(/\d{4}-\d{2}/) || name.match(/^\d{4}$/) || name === "Default") {
          applyBankInfoDisplay(s, record);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, action: "person_settings_updated" })).setMimeType(ContentService.MimeType.JSON);
    }

    // 1. TIM HOAC TAO TAB THEO target_sheet_tab / target_tab / cycle_tag (hỗ trợ sheet_mode === "year")
    var rawTab = record.target_sheet_tab || record.target_tab || record.cycle_tag || "Default";
    if (String(record.sheet_mode || "").toLowerCase() === "year") {
      var yearMatch = String(rawTab).match(/^(\d{4})(?:-\d{2})?$/);
      if (yearMatch) rawTab = yearMatch[1];
    }
    var tabName = rawTab;
    var sheet = ss.getSheetByName(tabName);

    if (!sheet) {
      sheet = ss.insertSheet(tabName);
    }

    // 2. LUON dam bao header + format (không skip)
    ensureSetup(sheet);

    // 2b. BANK INFO + QR IMAGE — respect display toggles (sheet_show_bank_account / sheet_show_qr_image)
    applyBankInfoDisplay(sheet, record);

    // 3. TIM ROW THEO ID
    var rowIndex = findRowById(sheet, record.id);

    // 4. DELETE — use sheet.deleteRow() to truly remove the row, save/restore summary M:O
    if (action === "DELETE" || record.status === "void") {
      if (rowIndex > -1) {
        // Save M1:N5 (labels) before delete — O2:O5 will be re-set as formulas
        var summaryLabels = sheet.getRange("M1:N5").getValues();
        var bankInfoM6 = sheet.getRange("M6").getFormula() || sheet.getRange("M6").getValue();
        var qrFormula = sheet.getRange("M7").getFormula();

        // True row deletion — no ghost rows, no ARRAYFORMULA artifacts
        sheet.deleteRow(rowIndex);

        // Restore labels (M1:N5 only, O2:O5 are formulas)
        sheet.getRange("M1:N5").setValues(summaryLabels);
        // Restore M6 bank info (deleteRow shifts cell up if deleted row ≤ 6)
        if (bankInfoM6) {
          sheet.getRange("M6").setFormula(bankInfoM6);
        }

        // Re-apply O2:O5 formulas (getValues returns computed values, not formula strings)
        sheet.getRange("O1").setValue("Value");
        sheet.getRange("O2").setFormula('=SUMIFS(F:F;B:B;"In") * -1');
        sheet.getRange("O3").setFormula('=SUMIFS(F:F;B:B;"Out")');
        sheet.getRange("O4").setFormula("=SUM(I:I)");
        sheet.getRange("O5").setFormula("=SUM(J:J)");

        // Re-assert M7:O18 merged cell + IMAGE formula (M7 shifted if deleted row ≤ 7)
        if (qrFormula && qrFormula.indexOf("IMAGE") !== -1) {
          try { sheet.getRange("M7:O18").merge(); } catch(e) {}
          sheet.getRange("M7:O18").setVerticalAlignment("middle");
          sheet.getRange("M7:O18").setHorizontalAlignment("center");
          sheet.getRange("M7").setFormula(qrFormula);
        }

        // Re-sort after delete — [SMART SORT] theo SortKey (Q)
        sortDataRows(sheet);
        // Re-apply array formulas
        applyArrayFormulas(sheet);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, action: "deleted" })).setMimeType(ContentService.MimeType.JSON);
    }

    // 4b. FULL_SYNC — clear and rewrite all data
    if (action === "FULL_SYNC" && record.records) {
      var syncedCount = syncSheetData(sheet, record.records);
      applyBankInfoDisplay(sheet, record);
      applyAllFormatting(sheet);
      applyArrayFormulas(sheet);
      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        action: "full_sync",
        target_tab: tabName,
        count: syncedCount,
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 4c. FULL_SYNC_YEAR — sync all year transactions into a single year-named sheet
    if (action === "FULL_SYNC_YEAR") {
      fullSyncYear(record);
      return ContentService.createTextOutput(JSON.stringify({ success: true, action: "full_sync_year", year: record.year, count: (record.records || []).length })).setMimeType(ContentService.MimeType.JSON);
    }

    // 5. MAP DATA
    var type = "Out";
    if (record.type === "income" || record.type === "repayment" || record.type === "transfer_in" || record.type === "cashback") {
      type = "In";
    }

    var mainRow = [
      record.id,                    // A: ID
      type,                         // B: Type
      formatDate(record.occurred_at),           // C: Date (DD-MM)
      "",                           // D: Shop (ARRAYFORMULA)
      record.notes || "",           // E: Notes
      record.amount || 0,           // F: Amount
      record.cashback_share_percent || "",       // G: % Back (blank if 0)
      record.cashback_share_fixed || "",         // H: đ Back (blank if 0)
      "",                           // I: Σ Back (ARRAYFORMULA)
      "",                           // J: Final Price (ARRAYFORMULA)
      record.recon || ""            // K: Recon (2-way: written from DB)
    ];
    var srcVal = record.shop_source || "";        // Q: Src
    var sortKeyVal = parseSortKey(record.notes);  // R: [SMART SORT] SortKey

    // 6. INSERT or UPDATE
    if (rowIndex > -1) {
      // 2-way: DB recon overwrites K. Older senders without a recon field
      // preserve the existing value (backward compatible).
      if (record.recon !== undefined) {
        mainRow[10] = record.recon || "";
      } else {
        var existingRecon = sheet.getRange(rowIndex, 11).getValue();
        mainRow[10] = existingRecon === null || existingRecon === undefined ? "" : existingRecon;
      }
      writeMainRows(sheet, rowIndex, [mainRow]);
      sheet.getRange(rowIndex, COL_SRC, 1, 2).setValues([[srcVal, sortKeyVal]]);
    } else {
      var nextRow = getNextDataRow(sheet);
      writeMainRows(sheet, nextRow, [mainRow]);
      sheet.getRange(nextRow, COL_SRC, 1, 2).setValues([[srcVal, sortKeyVal]]);
    }

    // 7. ALWAYS re-apply formatting + formulas on affected rows
    applyAllFormatting(sheet);
    applyArrayFormulas(sheet);

    // 7b. Re-hide A (ID), Q (Src), R (SortKey); keep K/L/M visible
    try { sheet.hideColumns(1); } catch (e) {}
    try { sheet.hideColumns(COL_SRC); } catch (e) {}
    try { sheet.hideColumns(COL_SORTKEY); } catch (e) {}
    try { sheet.showColumns(11, 3); } catch (e) {}

    // 8. Sort by date (column C) then by [SMART SORT] numeric slot key (R)
    sortDataRows(sheet);

    return ContentService.createTextOutput(JSON.stringify({ success: true })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    appendFlowLog('db_sync', 'fail', String(err && err.message ? err.message : err).slice(0, 400));
    return ContentService.createTextOutput(JSON.stringify({ error: err.message })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format date: "2026-08-01T..." → "2026-08-01" (ISO date string so Google Sheets parses it as a real Date object) */
