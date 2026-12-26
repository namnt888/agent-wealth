/** Finance OS - Bulk Payment Sheet: bank-template batch sync orchestrator (MBB / VIB / VPB profiles).
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project.
 * Phase helpers: BankTemplateScan.js (validate/scan/plan), BankTemplatePrune.js (guard/delete),
 * BankTemplateWrite.js (upsert/cleanup). Behavior is identical to the pre-split monolith. */

function handleBankTemplateBatchSync(ss, record, items, profile, columns) {
  var scanned = batchTemplateScan(ss, record, items, profile, columns);
  var ctx = {
    record: record, items: items, profile: profile, columns: columns, ss: ss,
    sheet: scanned.sheet, sheetName: scanned.sheetName, startRow: scanned.startRow,
    sheetColumns: scanned.sheetColumns, usedColumns: scanned.usedColumns, usedFields: scanned.usedFields,
    visibleWidth: scanned.visibleWidth, metaStartCol: scanned.metaStartCol, metaFields: scanned.metaFields,
    scanWidth: scanned.scanWidth, displayValues: scanned.displayValues, formulas: scanned.formulas,
    bankNumberCol: scanned.bankNumberCol, noteCol: scanned.noteCol, indexCol: scanned.indexCol,
    amountCol: scanned.amountCol, dataColumns: scanned.dataColumns, placeholderColumns: scanned.placeholderColumns,
    rows: scanned.rows, keyedRowNumbers: scanned.keyedRowNumbers, placeholderRows: scanned.placeholderRows,
    ghostRows: scanned.ghostRows, writtenRows: scanned.writtenRows, lastUsedRow: scanned.lastUsedRow,
    byKey: scanned.byKey, legacyRows: scanned.legacyRows, keyedLegacy: scanned.keyedLegacy, isVPB: scanned.isVPB,
    requestedKeys: Object.create(null), seenKeys: Object.create(null), legacyClaims: Object.create(null),
    upserts: [], removals: []
  };
  batchTemplatePlan(ctx);
  var removeRows = ctx.removals.filter(function (row, index) { return ctx.removals.indexOf(row) === index; })
    .sort(function (a, b) { return b - a; });
  removeRows = batchTemplateMergeGhostRemovals(record, scanned.isVPB, scanned.ghostRows, removeRows);
  ctx.removeRows = removeRows;
  if (record.prune_only) {
    var guard = batchTemplateGuardPrune(ctx);
    if (guard) return guard;
  }
  var appendCount = ctx.upserts.filter(function (entry) { return !entry.target; }).length;
  var extraRows = Math.max(0, scanned.lastUsedRow + appendCount - scanned.sheet.getMaxRows());
  if (extraRows) scanned.sheet.insertRowsAfter(scanned.sheet.getMaxRows(), extraRows);
  var deleted = batchTemplateDeleteRows(ctx);
  ctx.removeRows = deleted.removeRows;
  ctx.lastUsedRow = deleted.lastUsedRow;
  ctx.preserveTemplateRows = deleted.preserveTemplateRows;
  var written = batchTemplateApplyUpserts(ctx);
  var cleaned = batchTemplateCleanup(ctx);
  ctx.sheet.hideColumns(ctx.metaStartCol, ctx.metaFields.length);
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    status: "ok",
    action: "batch_sync",
    tab: ctx.sheetName,
    cycle_month: String(record.cycle_month || record.cycle_tag || ""),
    count: ctx.upserts.length,
    removed: ctx.removeRows.length,
    remaining_count: record.prune_only ? scanned.rows.length - ctx.removeRows.length : undefined,
    appended: written.appended,
    updated: written.updated,
    shifted: deleted.shifted,
    placeholders_cleared: cleaned.clearedPlaceholders,
    idempotency_key: record.idempotency_key || "",
    total_amount: written.totalAmount
  })).setMimeType(ContentService.MimeType.JSON);
}
