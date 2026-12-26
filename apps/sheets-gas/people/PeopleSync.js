/** Finance OS - Person Debt Sheet: full-sync engine (year sync, row mapping, dedupe, slot key).
 * Deployed with Code.js + FinanceCommon.js + other people/*.js in one Apps Script project. */

/**
 * Full sync YEAR mode: all transactions of the year go into a single sheet.
 * Creates or reuses sheet named by the year (e.g. "2026").
 */

function fullSyncYear(record) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var year = record.year || new Date().getFullYear().toString();
  var sheet = ss.getSheetByName(year);
  if (!sheet) {
    sheet = ss.insertSheet(year);
  }
  ensureSetup(sheet);
  if (record.records && record.records.length > 0) {
    syncSheetData(sheet, record.records);
  }
  applyBankInfoDisplay(sheet, record);
}

function syncSheetData(sheet, records) {
  var uniqueRecords = dedupeSyncRecords(records || []);

  // 1. Save summary table (M:O)
  var summaryData = sheet.getRange("M1:O5").getValues();

  // 2. Sort by date + slot (NOT services-first — date priority)
  var sorted = uniqueRecords.slice().sort(function(a, b) {
    var aDate = (a.occurred_at || "").split("T")[0];
    var bDate = (b.occurred_at || "").split("T")[0];
    if (aDate !== bDate) return aDate < bDate ? -1 : 1;

    // [SMART SORT] Then by slot number parsed from notes (handles Đơn/Don + missing diacritics + Avakid->last)
    var aSlot = parseSortKey(a.notes);
    var bSlot = parseSortKey(b.notes);
    return aSlot - bSlot;
  });

  // 3. Build rows: A..K (11 cols) + hidden Src/SortKey pair (v17 layout)
  var rows = sorted.map(function(r) {
    var type = "Out";
    if (r.type === "income" || r.type === "repayment" || r.type === "transfer_in" || r.type === "cashback") {
      type = "In";
    }
    return {
      main: [
        r.id,                            // A: ID
        type,                            // B: Type
        formatDate(r.occurred_at),       // C: Date (DD-MM)
        "",                              // D: Shop (ARRAYFORMULA)
        r.notes || "",                   // E: Notes
        r.amount || 0,                   // F: Amount
        r.cashback_share_percent || "",  // G: % Back (blank if 0)
        r.cashback_share_fixed || "",    // H: đ Back (blank if 0)
        "",                              // I: Σ Back (ARRAYFORMULA)
        "",                              // J: Final Price (ARRAYFORMULA)
        r.recon || ""                   // K: Recon (2-way: written from DB)
      ],
      src: r.shop_source || "",          // P: Src
      sortKey: parseSortKey(r.notes)     // Q: [SMART SORT] SortKey
    };
  });

  // 4. Resize sheet to fit data + margin, clear and write sorted rows
  var minRows = Math.max(rows.length + 5, 100); // keep at least 100 rows
  var totalRows = sheet.getMaxRows();
  if (totalRows > minRows) {
    sheet.deleteRows(minRows + 1, totalRows - minRows);
  }
  clearWritableDataRows(sheet, 2, minRows, true);
  sheet.getRange(2, COL_SRC, minRows, 2).clearContent().clearFormat();
  if (rows.length > 0) {
    writeDataRows(sheet, rows);
  }

  // 5. Restore summary table (M:O)
  sheet.getRange("M1:O5").setValues(summaryData);

  // 6. Apply formatting (borders only, no background color)
  var numRows = rows.length;
  for (var i = 0; i < numRows; i++) {
    var row = i + 2;
    var rowRange = sheet.getRange(row, 1, 1, 11);
    rowRange.setBorder(true, true, true, true, true, true, '#000000', SpreadsheetApp.BorderStyle.SOLID);
    rowRange.setFontSize(12);
  }

  // 7. Auto-resize E (Notes) and G (% Back)
  sheet.autoResizeColumn(5);
  sheet.autoResizeColumn(7);

  // 8. Hide A (ID), P (Src) and Q (SortKey); keep K/L visible
  try { sheet.hideColumns(1); } catch (e) {}
  try { sheet.hideColumns(COL_SRC); } catch (e) {}
  try { sheet.hideColumns(COL_SORTKEY); } catch (e) {}
  try { sheet.showColumns(11, 3); } catch (e) {}

  // 9. Restore summary formulas
  sheet.getRange("O2").setFormula('=SUMIFS(F:F;B:B;"In") * -1');
  sheet.getRange("O3").setFormula('=SUMIFS(F:F;B:B;"Out")');
  sheet.getRange("O4").setFormula("=SUM(I:I)");
  sheet.getRange("O5").setFormula("=SUM(J:J)");

  // 9b. Restore only missing, outdated, or broken array formulas.
  applyArrayFormulas(sheet);

  // 10. Apply alignment
  sheet.getRange("B2:B1000").setHorizontalAlignment("center");
  sheet.getRange("C2:C1000").setHorizontalAlignment("center");
  sheet.getRange("D2:D1000").setHorizontalAlignment("center");

  // 11. Apply conditional formatting for "In" rows
  var rules = sheet.getConditionalFormatRules();
  var newRules = rules.filter(function(rule) {
    var ranges = rule.getRanges();
    return !ranges.some(function(range) {
      return range.getColumn() === 2;
    });
  });
  var inRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$B2="In"')
    .setBackground('#dcfce7')
    .setRanges([sheet.getRange('A2:K1000')])
    .build();
  newRules.push(inRule);
  sheet.setConditionalFormatRules(newRules);

  // 12. Toast
  SpreadsheetApp.getActive().toast('Full sync: ' + rows.length + ' rows written.', 'Flow', 5);
  return rows.length;
}

function dedupeSyncRecords(records) {
  var uniqueRecords = [];
  var indexesById = Object.create(null);
  records.forEach(function(record) {
    if (!record || record.id === undefined || record.id === null || record.id === "") {
      throw new Error("FULL_SYNC record is missing txn_id");
    }
    var id = String(record.id);
    if (Object.prototype.hasOwnProperty.call(indexesById, id)) {
      uniqueRecords[indexesById[id]] = record;
    } else {
      indexesById[id] = uniqueRecords.length;
      uniqueRecords.push(record);
    }
  });
  return uniqueRecords;
}

/**
 * Sprint 7C: Batch Excel / Auto-Pay Projection Sync (read-only view of Turso card_autopay_items).
 * Tab name defaults to Batch_YYYY-MM (or explicit target_sheet_tab e.g. MBB_2026-12 / VIB_2026-12).
 */

/**
 * Sprint 7C: Batch Excel / Auto-Pay Projection Sync (read-only view of Turso card_autopay_items).
 * Tab name defaults to Batch_YYYY-MM (or explicit target_sheet_tab e.g. MBB_2026-12 / VIB_2026-12).
 */

function parseSortKey(notes) {
  if (!notes) return 999999;

  // Strategy 1: normalize chuẩn (bỏ dấu) -> "Đơn" == "Don"
  var normalized = notes
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  var m = normalized.match(/\bdon\s*(\d+)/);
  if (m && m[1]) {
    return parseInt(m[1], 10);
  }

  // Strategy 2: fallback cho trường hợp notes bị corrupt (mojibake: "Đơn" -> "?n")
  // Bắt số đứng sau một từ kết thúc bằng 'n' (don/?n/đon đều kết thúc 'n'),
  // bỏ qua từ không có số ngay sau (vd "Đơn Avakid" -> Infinity).
  var m2 = notes.match(/\b\w*n\b[^\d]*(\d+)/);
  if (m2 && m2[1]) {
    return parseInt(m2[1], 10);
  }

  // Không có số (vd: Avakid, Tiền điện, 17 PM...) -> luôn xuống cuối
  return 999999;
}

// ---------------------------------------------------------------------------
// Data-block helpers (v17) — data spans two ranges: A..K (11) + Q:R (Src/SortKey)
// so we read/write/sort them together in JS (Sheets .sort() can't span ranges).
// ---------------------------------------------------------------------------

/** Read data rows into { main:[A..K], src, sortKey } objects. */
