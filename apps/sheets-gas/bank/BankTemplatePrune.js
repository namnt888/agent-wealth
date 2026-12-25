/** Finance OS - Bulk Payment Sheet: prune ghost merge, signed-preview guard, row deletion and metadata normalization.
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project. */

function batchTemplateMergeGhostRemovals(record, isVPB, ghostRows, removeRows) {
  if (record.prune_only && !isVPB) {
    // v37: include orphan/draft ghost rows (no data, leftover metadata/placeholders)
    // in the prune removal set so the preview shows them and confirm deletes them
    // with a real row shift. VPB keeps preserve-in-place (template prefills).
    ghostRows.forEach(function (rowNumber) {
    if (removeRows.indexOf(rowNumber) < 0) removeRows.push(rowNumber);
    });
    removeRows = removeRows.filter(function (row, index) { return removeRows.indexOf(row) === index; })
    .sort(function (a, b) { return b - a; });
  }
  return removeRows;
}

function batchTemplateGuardPrune(ctx) {
  var record = ctx.record, sheetName = ctx.sheetName, rows = ctx.rows, ghostRows = ctx.ghostRows, removeRows = ctx.removeRows;
  var startRow = ctx.startRow, scanWidth = ctx.scanWidth, metaStartCol = ctx.metaStartCol, metaFields = ctx.metaFields;
  var isVPB = ctx.isVPB, placeholderColumns = ctx.placeholderColumns, formulas = ctx.formulas, displayValues = ctx.displayValues;
  var usedColumns = ctx.usedColumns;
  var before = rows.filter(function (row) { return removeRows.indexOf(row.row) >= 0; });
  ghostRows.forEach(function (rowNumber) {
    if (removeRows.indexOf(rowNumber) >= 0 && before.every(function (row) { return row.row !== rowNumber; })) {
      before.push({ row: rowNumber, key: "", ghost: true, amount: "", cycleId: "", clusterKey: "", cycleMonth: "", signature: "" });
    }
  });
  before.sort(function (a, b) { return b.row - a.row; });
  before.forEach(function (row) {
    if (row.ghost) return;   // v37: orphan ghost — entire row is deleted, managed content only
    var index = row.row - startRow;
    for (var column = 1; column <= scanWidth; column++) {
      var metadataColumn = column >= metaStartCol && column < metaStartCol + metaFields.length;
      var preservedTemplateFormula = isVPB && placeholderColumns[column] && formulas[index][column - 1];
      if ((formulas[index][column - 1] && !preservedTemplateFormula) || (!usedColumns[column] && !metadataColumn && String(displayValues[index][column - 1]) !== "")) {
        throw new Error("BATCH_SHEET_PRUNE_UNMANAGED_CONTENT");
      }
    }
  });
  if (record.preview_only) {
    return ContentService.createTextOutput(JSON.stringify({
      success: true, status: "preview", action: "batch_prune", tab: sheetName,
      before: before, after_preview: { removed_count: before.length, remaining_count: rows.length - before.filter(function (row) { return !row.ghost; }).length }
    })).setMimeType(ContentService.MimeType.JSON);
  }
  if (!Array.isArray(record.expected_before) || JSON.stringify(record.expected_before) !== JSON.stringify(before)) {
    throw new Error("BATCH_SHEET_STALE_PREVIEW");
  }
  // v35: also verify the Worker's signed `before_hash` (canonical-JSON
  // SHA-256) when present. This binds the delete to the exact preview the
  // reviewer approved, independent of JSON key ordering during transport.
  if (record.expected_before_hash && String(record.expected_before_hash) !== batchBeforeHash(before)) {
    throw new Error("BATCH_SHEET_STALE_PREVIEW");
  }
  if (!before.length) {
    return ContentService.createTextOutput(JSON.stringify({
      success: true, status: "ok", action: "batch_sync", tab: sheetName,
      count: 0, removed: 0, remaining_count: rows.length, appended: 0, updated: 0, shifted: 0
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function batchTemplateDeleteRows(ctx) {
  var sheet = ctx.sheet, record = ctx.record, items = ctx.items, isVPB = ctx.isVPB;
  var displayValues = ctx.displayValues, dataColumns = ctx.dataColumns, keyedRowNumbers = ctx.keyedRowNumbers;
  var startRow = ctx.startRow, removeRows = ctx.removeRows, lastUsedRow = ctx.lastUsedRow;
  var rows = ctx.rows, metaStartCol = ctx.metaStartCol, metaFields = ctx.metaFields;
  var shifted = 0;
// v37: preserve-in-place ONLY for VPB, whose template ships prefilled
// BANKID=0/spacer rows (A2:A201 index + BANKID 0) that must stay so the next
// append lands on the same row. VIB/MBB/any other bank must DELETE the pruned
// row so no stale STT/bank-name/gap is left and real rows shift up.
// Deriving this from `placeholderRows.length` was the v35 bug: a partially
// cleared VIB row (index@A + mapped_bank_name@F — both placeholder columns)
// was misclassified as a template prefill, so the prune cleared B:E in place
// and left the row + bank name behind instead of deleting it (fixed v36).
// v37 additionally deletes no-data orphan rows (ghosts) on prune so leftover
// STT/bank-name + stale metadata rows disappear and real rows shift up.
// Delete pruned rows for ALL banks (MBB, VIB, VPB) so surviving rows shift up
// cleanly with no blank gap. On VPB, Google Sheets automatically shifts
// row-relative VLOOKUP formulas in the BANKID column when deleting a row.
var preserveTemplateRows = false;
// v37: identify template prefill/orphan rows — rows with data in data columns
// (bank_number, receiver_name, amount, note) but no storedKey (no DB row_key
// in metadata H-N). These are leftover from the bank template's sample rows
// (Nguyễn Văn A/B, "314 - NH Quốc tế VIB", "203 - Vietcombank") and must be
// deleted so real rows shift up. VPB is excluded (preserve-in-place for
// template prefill rows).
if (!isVPB && !record.prune_only) {
  // Build set of receiver_names from items being synced, so we can distinguish
  // template prefill rows from real transactions. Real synced rows would have
  // their receiver_name in this set; template samples would not.
  var syncedReceivers = {};
  if (items && items.length > 0) {
    items.forEach(function (item) {
      var rname = String(item.receiver_name || "").trim();
      if (rname) syncedReceivers[rname] = true;
    });
  }
  for (var r = 0; r < displayValues.length; r++) {
    var rowNum = startRow + r;
    if (removeRows.indexOf(rowNum) >= 0) continue; // already marked
    if (keyedRowNumbers[rowNum]) continue; // valid keyed transaction (including legacy-shifted metadata)
    var hasData = dataColumns.some(function (column) {
      return String(displayValues[r][column - 1] || "").trim() !== "";
    });
    if (hasData) {
      // If the row's receiver_name matches a synced item, it's a real
      // transaction — keep it (don't mark for deletion).
      var rowReceiver = String(displayValues[r][dataColumns[1] - 1] || "").trim(); // receiver_name column
      if (syncedReceivers[rowReceiver]) continue; // real transaction — skip deletion
      // This is a template prefill orphan — mark for deletion
      // so it gets deleted and real rows shift up.
      if (removeRows.indexOf(rowNum) < 0) removeRows.push(rowNum);
    }
  }
  removeRows = removeRows.filter(function (row, index) { return removeRows.indexOf(row) === index; })
    .sort(function (a, b) { return b - a; });
}
if (!preserveTemplateRows) {
  removeRows.forEach(function (rowNumber) {
    sheet.deleteRow(rowNumber);
    shifted += Math.max(0, lastUsedRow - rowNumber);
    lastUsedRow--;
  });
}
// Normalize any surviving row whose metadata was shifted 1 column left (G..L -> H..M)
// so subsequent syncs/prunes see canonical metadata columns.
rows.forEach(function (row) {
  if (!row.legacyShiftedMeta || removeRows.indexOf(row.row) >= 0) return;
  var shiftedRow = row.row - removeRows.filter(function (removed) { return removed < row.row; }).length;
  sheet.getRange(shiftedRow, metaStartCol - 1, 1, 1).setValue("");
  sheet.getRange(shiftedRow, metaStartCol, 1, metaFields.length).setValues([[
    row.cycleId || "",
    row.clusterKey || "",
    row.cycleMonth || "",
    row.cardId || "",
    row.itemId || "",
    row.key || ""
  ]]);
});
  return {
    removeRows: removeRows, lastUsedRow: lastUsedRow, shifted: shifted,
    preserveTemplateRows: preserveTemplateRows
  };
}
