/** Finance OS - Bulk Payment Sheet: template profile validation, sheet scan/classification, and upsert/removal planning.
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project. */

function batchTemplateScan(ss, record, items, profile, columns) {
var sheetName = String(profile.sheet_name || "").trim();
if (!sheetName) throw new Error("Missing batch template sheet_name");
var sheet = ss.getSheetByName(sheetName);
if (!sheet) throw new Error("Batch template sheet not found: " + sheetName);
var startRow = Number(profile.data_start_row || 0);
if (!Number.isInteger(startRow) || startRow < 2 || startRow > sheet.getMaxRows()) throw new Error("Invalid batch template data_start_row");

var sheetColumns = columns;
if (profile && profile.sheet_columns_json) {
  var parsedSheetColumns = Array.isArray(profile.sheet_columns_json)
    ? profile.sheet_columns_json
    : JSON.parse(String(profile.sheet_columns_json));
  if (Array.isArray(parsedSheetColumns) && parsedSheetColumns.length) sheetColumns = parsedSheetColumns;
}
var usedColumns = Object.create(null);
var usedFields = Object.create(null);
var visibleWidth = sheetColumns.reduce(function (max, column, index) {
  if (!column || !column.field || (column.col && !/^[A-Za-z]+$/.test(String(column.col).trim()))) {
    throw new Error("BATCH_SHEET_INVALID_PROFILE");
  }
  var number = sheetColumnNumber(column, index + 1);
  if (usedColumns[number] || (column.field !== "spacer" && usedFields[column.field])) {
    throw new Error("BATCH_SHEET_INVALID_PROFILE");
  }
  usedColumns[number] = true;
  usedFields[column.field] = true;
  return Math.max(max, number);
}, 1);
var metaStartCol = visibleWidth + 2;
if (profile && profile.sheet_name === "Danh sách chuyển tiền" && visibleWidth < 6) metaStartCol = 8; // VIB: keep F formula untouched when F is omitted from profile; metadata starts at H
var metaFields = ["cycle_id", "cluster_key", "cycle_month", "card_account_id", "item_id", "row_key"];
var sheetLastRow = typeof sheet.getLastRow === "function" ? sheet.getLastRow() : sheet.getMaxRows();
var scanLastRow = Math.min(sheet.getMaxRows(), Math.max(sheetLastRow, startRow));
var rowCount = scanLastRow - startRow + 1;
var scanWidth = Math.max(sheet.getLastColumn(), metaStartCol + metaFields.length - 1);
if (scanWidth > sheet.getMaxColumns()) {
  sheet.insertColumnsAfter(sheet.getMaxColumns(), scanWidth - sheet.getMaxColumns());
}
var scanRange = sheet.getRange(startRow, 1, rowCount, scanWidth);
var displayValues = scanRange.getDisplayValues();
var formulas = scanRange.getFormulas();
var bankNumberCol = sheetFieldColumn(sheetColumns, "bank_number");
var noteCol = sheetFieldColumn(sheetColumns, "note");
var indexCol = sheetFieldColumn(sheetColumns, "index");
var amountCol = sheetFieldColumn(sheetColumns, "amount");
if (!bankNumberCol || !noteCol || !amountCol) throw new Error("Batch template lacks bank_number/note/amount columns");
// Content columns decide whether a row is a real transfer. Template prefill
// (STT/index, BANKID/spacer, mapped bank name) must not count as data:
// vpbank.xlsx ships A2:A201 = 1..200 and BANKID 0, so counting them would
// append the first real payment at row 202 instead of row 2.
var dataColumns = ["bank_number", "receiver_name", "amount", "note"].map(function (field) {
  return sheetFieldColumn(sheetColumns, field);
}).filter(function (column) { return column > 0; });
if (!dataColumns.length) throw new Error("BATCH_SHEET_INVALID_PROFILE");
var placeholderColumns = Object.create(null);
sheetColumns.forEach(function (column, index) {
  if (column.field === "index" || column.field === "spacer"
      || column.field === "mapped_bank_name" || column.field === "bank_id") {
    placeholderColumns[sheetColumnNumber(column, index + 1)] = true;
  }
});
var rows = [];
var keyedRowNumbers = Object.create(null);
var placeholderRows = [];
var ghostRows = [];
var writtenRows = Object.create(null);
var lastUsedRow = startRow - 1;
var byKey = Object.create(null);
var legacyRows = Object.create(null);
var keyedLegacy = Object.create(null);
var bankCode = String((record && (record.export_bank || (profile && profile.bank) || "")) || "").toUpperCase();
var isVPB = bankCode === "VPB" || String(profile.sheet_name || "").trim() === "Batch";
for (var r = 0; r < displayValues.length; r++) {
  var metadata = displayValues[r].slice(metaStartCol - 1, metaStartCol - 1 + metaFields.length);
  var hasData = dataColumns.some(function (column) { return String(displayValues[r][column - 1] || "").trim() !== ""; });
  if (!hasData) {
    var occupied = displayValues[r].some(function (value) { return String(value) !== ""; })
      || formulas[r].some(function (value) { return value !== ""; });
    var rowHasNonPlaceholderFormula = formulas[r].some(function (value, columnIndex) {
      if (value === "") return false;
      return !(isVPB && placeholderColumns[columnIndex + 1] === true);
    });
    var placeholderOnly = occupied && !rowHasNonPlaceholderFormula && displayValues[r].every(function (value, columnIndex) {
      if (String(value) === "") return true;
      var columnNumber = columnIndex + 1;
      if (columnNumber >= metaStartCol && columnNumber < metaStartCol + metaFields.length) return false;
      return placeholderColumns[columnNumber] === true;
    });
    var metaPresent = metadata.some(function (value) { return String(value) !== ""; });
    // v37: on prune (VIB/MBB only) any no-data row is an orphan/draft ghost —
    // leftover STT/bank-name or stale cycle:card metadata with no transfer.
    // Delete it so real rows shift up; never treat it as prefill (that's VPB).
    if (record.prune_only && !isVPB) {
      if (metaPresent || (occupied && placeholderOnly)) { ghostRows.push(startRow + r); continue; }
      if (!occupied && !rowHasNonPlaceholderFormula) continue;   // fully blank row: not a ghost
      lastUsedRow = startRow + r;                    // occupied real content, leave for now
      continue;
    }
    if (metaPresent) throw new Error("BATCH_SHEET_INVALID_METADATA at row " + (startRow + r));
    if (placeholderOnly) placeholderRows.push(startRow + r);
    else if (occupied) lastUsedRow = startRow + r;
    continue;
  }
  lastUsedRow = startRow + r;
  var legacyKey = bankBatchKey(displayValues[r][bankNumberCol - 1], displayValues[r][noteCol - 1]);
  var cycleId = String(metadata[0] || "").trim();
  var cardId = String(metadata[3] || "").trim();
  var storedKey = String(metadata[5] || "").trim();
  var legacyShiftedMeta = false;
  var metaValid = Boolean(cycleId && cardId && storedKey === cycleId + ":" + cardId);
  // Legacy VIB rows written before F was included in visibleWidth have valid 6-column
  // metadata starting at metaStartCol - 1 (G..L instead of H..M). Accept and normalize them.
  if (!metaValid && metaStartCol - 1 > visibleWidth) {
    var shiftedMeta = displayValues[r].slice(metaStartCol - 2, metaStartCol - 2 + metaFields.length);
    var sCycleId = String(shiftedMeta[0] || "").trim();
    var sCardId = String(shiftedMeta[3] || "").trim();
    var sStoredKey = String(shiftedMeta[5] || "").trim();
    if (sCycleId && sCardId && sStoredKey === sCycleId + ":" + sCardId) {
      metadata = shiftedMeta;
      cycleId = sCycleId;
      cardId = sCardId;
      storedKey = sStoredKey;
      metaValid = true;
      legacyShiftedMeta = true;
    }
  }
  // Skip strict validation if ALL metadata fields are empty/whitespace-only
  // (template prefill rows from initial sheet creation)
  if ((cycleId || cardId || storedKey) && !metaValid) {
    throw new Error("BATCH_SHEET_INVALID_METADATA at row " + (startRow + r));
  }
  // Template prefill rows: has visible data (hasData=true) but no metadata
  // (storedKey, cycleId, cardId all empty). These are sample/template rows
  // left from initial sheet creation; delete for VIB/MBB so real rows shift up.
  if (hasData && !storedKey && !cycleId && !cardId && !isVPB) {
    ghostRows.push(startRow + r);
    continue;
  }
  var row = {
    row: startRow + r,
    key: storedKey,
    cycleId: cycleId,
    clusterKey: String(metadata[1] || "").trim(),
    cycleMonth: String(metadata[2] || "").trim(),
    cardId: cardId,
    itemId: String(metadata[4] || "").trim(),
    legacyShiftedMeta: legacyShiftedMeta,
    amount: String(displayValues[r][amountCol - 1] || "").trim(),
    signature: JSON.stringify([displayValues[r], formulas[r]])
  };
  rows.push(row);
  if (storedKey) {
    if (byKey[storedKey]) throw new Error("BATCH_SHEET_DUPLICATE_KEY at row " + row.row);
    byKey[storedKey] = row;
    keyedRowNumbers[row.row] = true;
    if (legacyKey) keyedLegacy[legacyKey] = true;
  } else if (legacyKey) {
    (legacyRows[legacyKey] = legacyRows[legacyKey] || []).push(row);
  }
}
  return {
    sheet: sheet, sheetName: sheetName, startRow: startRow, sheetColumns: sheetColumns,
    usedColumns: usedColumns, usedFields: usedFields, visibleWidth: visibleWidth,
    metaStartCol: metaStartCol, metaFields: metaFields, scanWidth: scanWidth,
    displayValues: displayValues, formulas: formulas, bankNumberCol: bankNumberCol,
    noteCol: noteCol, indexCol: indexCol, amountCol: amountCol, dataColumns: dataColumns,
    placeholderColumns: placeholderColumns, rows: rows, keyedRowNumbers: keyedRowNumbers,
    placeholderRows: placeholderRows, ghostRows: ghostRows, writtenRows: writtenRows,
    lastUsedRow: lastUsedRow, byKey: byKey, legacyRows: legacyRows, keyedLegacy: keyedLegacy,
    isVPB: isVPB
  };
}




function batchTemplatePrepare(ctx, item, remove) {
  var record = ctx.record, byKey = ctx.byKey, legacyRows = ctx.legacyRows, keyedLegacy = ctx.keyedLegacy;
  var seenKeys = ctx.seenKeys, legacyClaims = ctx.legacyClaims, requestedKeys = ctx.requestedKeys, upserts = ctx.upserts, removals = ctx.removals;
  var cycle = String(item.cycle_id || "").trim();
  var card = String(item.card_account_id || "").trim();
  var key = cycle && card ? cycle + ":" + card : "";
  if ((cycle || card || item.row_key) && (!key || (item.row_key && String(item.row_key) !== key))) {
    throw new Error("BATCH_SHEET_INVALID_KEY: missing cycle_id/card_account_id or mismatched row_key");
  }
  if (!remove && !key) throw new Error("BATCH_SHEET_INVALID_KEY: missing cycle_id/card_account_id");
  if (key && seenKeys[key]) throw new Error("BATCH_SHEET_DUPLICATE_REQUEST_KEY");
  if (key) seenKeys[key] = true;
  if (record.prune_only) {
    if (!remove || !key) throw new Error("BATCH_SHEET_INVALID_KEY: missing cycle_id/card_account_id");
    var keyedTarget = byKey[key];
    if (keyedTarget && ((item.cluster_key && String(item.cluster_key) !== keyedTarget.clusterKey)
        || (item.cycle_month && String(item.cycle_month) !== keyedTarget.cycleMonth))) {
      throw new Error("BATCH_SHEET_PRUNE_SCOPE_MISMATCH");
    }
    if (keyedTarget) {
      removals.push(keyedTarget.row);
      return;
    }
    var legacy = bankBatchKey(item.account_number, item.memo);
    var candidates = legacy ? (legacyRows[legacy] || []).filter(function (row) {
      return normalizeBatchAmount(row.amount) === normalizeBatchAmount(item.amount);
    }) : [];
    if (candidates.length > 1) throw new Error("BATCH_SHEET_LEGACY_CONFLICT");
    if (candidates.length === 1) removals.push(candidates[0].row);
    return;
  }
  var legacy = bankBatchKey(item.account_number, item.memo);
  var candidates = legacy ? (legacyRows[legacy] || []) : [];
  if (candidates.length > 1 || (candidates.length && (legacyClaims[legacy] || keyedLegacy[legacy]))) {
    throw new Error("BATCH_SHEET_LEGACY_CONFLICT");
  }
  if (candidates.length) legacyClaims[legacy] = true;
  var target = key && byKey[key];
  if (target && candidates.length) throw new Error("BATCH_SHEET_LEGACY_CONFLICT");
  target = target || candidates[0] || null;
  if (remove) {
    if (target) removals.push(target.row);
  } else {
    requestedKeys[key] = true;
    upserts.push({ item: item, key: key, target: target });
  }
}


function batchTemplatePlan(ctx) {
  var record = ctx.record, items = ctx.items, rows = ctx.rows;
  var requestedKeys = ctx.requestedKeys, removals = ctx.removals;
  if (record.prune_only && (items.length || record.replace_scope)) {
    throw new Error("BATCH_SHEET_INVALID_PRUNE_SCOPE");
  }
items.forEach(function (item) {
  var amount = Number(item.amount);
  if (!isFinite(amount)) throw new Error("BATCH_SHEET_INVALID_AMOUNT");
  var skipped = String(item.item_status || item.status || "").toLowerCase() === "skipped";
  batchTemplatePrepare(ctx, item, amount <= 0 || Math.round(amount) <= 0 || skipped);
});
(record.remove_records || []).forEach(function (item) { batchTemplatePrepare(ctx, item, true); });
rows.forEach(function (row) {
  var scope = record.replace_scope;
  if (!scope || !row.key || !row.cycleMonth || !scope.cycle_month) return;
  if (String(scope.cycle_month) !== row.cycleMonth) return;
  if (scope.cycle_id && String(scope.cycle_id) !== row.cycleId) return;
  if (scope.cluster_key && String(scope.cluster_key) !== row.clusterKey) return;
  if (!requestedKeys[row.key]) removals.push(row.row);
});

}
