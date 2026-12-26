/** Finance OS - Bulk Payment Sheet: upsert writes, prune placeholder clearing, and template prefill cleanup.
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project. */

function batchTemplateApplyUpserts(ctx) {
  var sheet = ctx.sheet, record = ctx.record, sheetColumns = ctx.sheetColumns, visibleWidth = ctx.visibleWidth;
  var isVPB = ctx.isVPB, startRow = ctx.startRow, formulas = ctx.formulas, bankNumberCol = ctx.bankNumberCol;
  var metaStartCol = ctx.metaStartCol, metaFields = ctx.metaFields, removeRows = ctx.removeRows;
  var rows = ctx.rows, upserts = ctx.upserts, writtenRows = ctx.writtenRows, indexCol = ctx.indexCol;
  var lastUsedRow = ctx.lastUsedRow;
var totalAmount = 0;
var appended = 0;
var updated = 0;
var indexRows = rows.filter(function (row) { return removeRows.indexOf(row.row) < 0; })
  .map(function (row) { return row.row - removeRows.filter(function (removed) { return removed < row.row; }).length; });
upserts.forEach(function (entry) {
  var item = entry.item;
  var amount = Math.round(Number(item.amount));
  totalAmount += amount;
  var key = entry.key;
  var targetRow = entry.target && entry.target.row - removeRows.filter(function (row) { return row < entry.target.row; }).length;
  if (!targetRow) {
    targetRow = ++lastUsedRow;
    indexRows.push(targetRow);
    appended++;
  } else {
    updated++;
  }
  var values = {
    index: targetRow - startRow + 1,
    spacer: "",
    receiver_name: item.receiver_name || "",
    bank_number: item.account_number ? String(item.account_number) : "",
    mapped_bank_name: item.mapped_bank_name || "",
    bank_id: item.bank_id === 0 ? 0 : (item.bank_id || ""),
    amount: amount,
    note: item.memo || ""
  };
  var visibleRow = Array(visibleWidth).fill("");
  var existingRowFormulas = (targetRow >= startRow && targetRow - startRow < formulas.length) ? formulas[targetRow - startRow] : [];
  sheetColumns.forEach(function (column, index) {
    var colNum = sheetColumnNumber(column, index + 1);
    if (isVPB && column.field === "bank_id" && existingRowFormulas[colNum - 1]) {
      visibleRow[colNum - 1] = existingRowFormulas[colNum - 1];
    } else {
      visibleRow[colNum - 1] = values[column.field] || "";
    }
  });
  sheet.getRange(targetRow, bankNumberCol, 1, 1).setNumberFormat("@");
  sheet.getRange(targetRow, 1, 1, visibleWidth).setValues([visibleRow]);
  var metaRow = [item.cycle_id || "", item.cluster_key || "", item.cycle_month || record.cycle_month || "", item.card_account_id || "", item.item_id || "", key];
  sheet.getRange(targetRow, metaStartCol, 1, metaFields.length).setValues([metaRow]);
  writtenRows[targetRow] = true;
});
if (indexCol) {
  indexRows.forEach(function (rowToIndex) {
    var expectedIndex = rowToIndex - startRow + 1;
    var currentIdx = rowToIndex - startRow;
    var alreadySame = !removeRows.length && !writtenRows[rowToIndex]
      && currentIdx >= 0 && currentIdx < ctx.displayValues.length
      && String(ctx.displayValues[currentIdx][indexCol - 1] || "").trim() === String(expectedIndex);
    if (!alreadySame) {
      sheet.getRange(rowToIndex, indexCol, 1, 1).setValue(expectedIndex);
    }
  });
}
  return {
    totalAmount: totalAmount, appended: appended, updated: updated, lastUsedRow: lastUsedRow
  };
}

function batchTemplateCleanup(ctx) {
  var sheet = ctx.sheet, record = ctx.record, sheetColumns = ctx.sheetColumns, visibleWidth = ctx.visibleWidth;
  var isVPB = ctx.isVPB, startRow = ctx.startRow, formulas = ctx.formulas;
  var metaStartCol = ctx.metaStartCol, metaFields = ctx.metaFields, removeRows = ctx.removeRows;
  var placeholderRows = ctx.placeholderRows, writtenRows = ctx.writtenRows, upserts = ctx.upserts;
  var preserveTemplateRows = ctx.preserveTemplateRows;
// For bank sheets that pre-fill spacer/bank_id columns (e.g. VPB template rows
// 2-201 ship with BANKID=0), do not delete the whole row on prune: keep the
// placeholder/spacer cell so the next append lands at the same row instead of
// sliding past prefilled rows. Clear real transfer fields + metadata only.
if (record.prune_only && preserveTemplateRows && removeRows.length) {
  var pruneClearCols = sheetColumns.map(function (column, index) {
    return { n: sheetColumnNumber(column, index + 1), field: column.field };
  }).filter(function (c) { return c.field !== "index" && c.field !== "spacer" && c.field !== "bank_id"; })
    .map(function (c) { return c.n; });
  removeRows.slice().sort(function (a,b){return a-b;}).forEach(function (rowNumber) {
    pruneClearCols.forEach(function (colN) { sheet.getRange(rowNumber, colN, 1, 1).clearContent(); });
    sheet.getRange(rowNumber, metaStartCol, 1, metaFields.length).clearContent();
  });
}
var clearedPlaceholders = 0;
if (!record.prune_only && upserts.length && placeholderRows.length) {
  var clearRows = placeholderRows.filter(function (rowNumber) {
    if (writtenRows[rowNumber]) return false;
    // Preserve VPB template rows that carry BANKID VLOOKUP formulas
    var idx = rowNumber - startRow;
    if (isVPB && idx >= 0 && idx < formulas.length && formulas[idx].some(function (f) { return f !== ""; })) return false;
    return true;
  });
  var runStart = 0;
  var runEnd = 0;
  var flushRun = function () {
    if (!runStart) return;
    sheet.getRange(runStart, 1, runEnd - runStart + 1, visibleWidth).clearContent();
    clearedPlaceholders += runEnd - runStart + 1;
    runStart = 0;
    runEnd = 0;
  };
  for (var q = 0; q < clearRows.length; q++) {
    if (!runStart) { runStart = clearRows[q]; runEnd = clearRows[q]; continue; }
    if (clearRows[q] === runEnd + 1) { runEnd = clearRows[q]; continue; }
    flushRun();
    runStart = clearRows[q];
    runEnd = clearRows[q];
  }
  flushRun();
}
  return { clearedPlaceholders: clearedPlaceholders };
}
