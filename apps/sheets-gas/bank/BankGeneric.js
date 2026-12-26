/** Finance OS - Bulk Payment Sheet: generic (profile-less) batch sync fallback.
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project. */

/**
 * Finance OS - Bulk Payment / Auto-Pay Batch Sheet Sync & Prune (MBB / VIB / VPB).
 * Deployed together with FinanceCommon.js and people/PeopleSheet.js in one Apps Script project.
 * Depends on: appendFlowLog (FinanceCommon.js); routed from doPost on type=BATCH_SYNC.
 */

function handleBatchSync(ss, record) {
  var cycleMonth = String((record && (record.cycle_month || record.cycle_tag)) || "Unknown").trim();
  var tabName = String((record && (record.target_sheet_tab || record.target_tab)) || ("Batch_" + cycleMonth)).trim();
  var items = (record && Array.isArray(record.records)) ? record.records : [];
  var profile = record && record.export_profile;
  var profileColumns = [];
  if (profile && profile.columns_json) {
    try {
      var parsedColumns = Array.isArray(profile.columns_json)
        ? profile.columns_json
        : JSON.parse(String(profile.columns_json));
      if (Array.isArray(parsedColumns)) profileColumns = parsedColumns;
    } catch (_) {
      throw new Error("Invalid batch export profile columns_json");
    }
  }
  if (profile && profileColumns.length === 0) throw new Error("BATCH_SHEET_INVALID_PROFILE");
  if (profileColumns.length > 0) {
    return handleBankTemplateBatchSync(ss, record, items, profile, profileColumns);
  }
  if (record.replace_scope && (record.replace_scope.cycle_id || record.replace_scope.cluster_key)) {
    throw new Error("BATCH_SHEET_GENERIC_SCOPE_UNSUPPORTED");
  }
  items = items.filter(function (item) {
    var amount = Number(item.amount);
    if (!isFinite(amount)) throw new Error("BATCH_SHEET_INVALID_AMOUNT");
    return Math.round(amount) > 0 && String(item.item_status || item.status || "").toLowerCase() !== "skipped";
  });

  var sheet = ss.getSheetByName(tabName);
  if (!sheet) sheet = ss.insertSheet(tabName);

  var genericHeaders = [
    "STT",
    "Cụm thẻ",
    "Bank nguồn",
    "Thẻ / TK nhận",
    "STK nhận",
    "Ngân hàng",
    "Số tiền",
    "Nội dung CK",
    "Trạng thái",
    "UUID giao dịch"
  ];
  var headers = profileColumns.length > 0
    ? profileColumns.map(function (column) { return column.header || column.field; })
    : genericHeaders;
  var numCols = headers.length;
// Respect data_start_row from profile (VIB=5, MBB=2, VPB=2)
// so the sync only touches the data area and preserves the header/format above it.

var dataStartRow = profile && profile.data_start_row ? Number(profile.data_start_row) : 2;

var maxRows = Math.max(items.length + 5, 30);

// Only clear from data_start_row downward; preserve header and rows above
if (dataStartRow > 1) {
  sheet.getRange(dataStartRow, 1, sheet.getMaxRows() - dataStartRow + 1, numCols).clearContents();
  sheet.getRange(dataStartRow, 1, sheet.getMaxRows() - dataStartRow + 1, numCols).clearFormats();
} else {
  sheet.clearContents();
  sheet.clearFormats();
}

  // Header row
  sheet.getRange(1, 1, 1, numCols)
    .setValues([headers])
    .setFontWeight("bold")
    .setFontSize(11)
    .setBackground("#1e293b")
    .setFontColor("#ffffff")
    .setHorizontalAlignment("center");
  sheet.setFrozenRows(1);

  var totalAmount = 0;
  var rows = items.map(function (item, idx) {
    var amt = Math.round(Number(item.amount || 0));
    totalAmount += amt;
    var values = {
      index: idx + 1,
      receiver_name: item.receiver_name || "",
      bank_number: item.account_number ? "'" + String(item.account_number) : "",
      mapped_bank_name: item.mapped_bank_name || item.mbb_bank_name || item.vib_bank_name || item.bank_name || "",
      amount: amt,
      note: item.memo || ""
    };
    if (profileColumns.length > 0) {
      return profileColumns.map(function (column) { return values[column.field] || ""; });
    }

    return [
      idx + 1,
      item.cluster_name || "",
      item.source_bank_name || "",
      item.card_name || "",
      item.account_number ? "'" + String(item.account_number) : "",
      item.bank_name || "",
      amt,
      item.memo || "",
      String(item.status || "PENDING").toUpperCase(),
      item.txn_uuid || ""
    ];
  });

  if (rows.length > 0) {
    sheet.getRange(dataStartRow, 1, rows.length, numCols).setValues(rows).setFontSize(11);
    sheet.getRange(dataStartRow, 1, rows.length, numCols)
      .setBorder(true, true, true, true, true, true, "#cbd5e1", SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(dataStartRow, 1, rows.length, 1).setHorizontalAlignment("center");
    var bankAmountCol = profileColumns.findIndex(function (column) { return column.field === "amount"; }) + 1;
    if (!bankAmountCol) bankAmountCol = 7;
    sheet.getRange(dataStartRow, bankAmountCol, rows.length, 1).setNumberFormat("#,##0").setHorizontalAlignment("right");
    if (profileColumns.length === 0) {
      sheet.getRange(dataStartRow, 9, rows.length, 1).setHorizontalAlignment("center").setFontWeight("bold");
    }
  }

  // Summary total row
  var summaryRow = dataStartRow + rows.length;
  var amountCol = profileColumns.findIndex(function (column) { return column.field === "amount"; }) + 1;
  if (!amountCol) amountCol = 7;
  var amountLetter = String.fromCharCode(64 + amountCol);
  var sumFormula = rows.length > 0 ? ("=SUM(" + amountLetter + (dataStartRow + 1) + ":" + amountLetter + (dataStartRow + rows.length) + ")") : "=0";
  var summaryValues = Array(numCols).fill("");
  summaryValues[0] = "";
  summaryValues[1] = "TỔNG CỘNG (" + cycleMonth + ")";
  summaryValues[Math.min(3, numCols - 1)] = rows.length + " lệnh";
  summaryValues[amountCol - 1] = sumFormula;
  sheet.getRange(summaryRow, 1, 1, numCols)
    .setValues([summaryValues])
    .setFontWeight("bold")
    .setFontSize(11)
    .setBackground("#f1f5f9")
    .setBorder(true, true, true, true, false, false, "#334155", SpreadsheetApp.BorderStyle.SOLID);
  sheet.getRange(summaryRow, amountCol).setNumberFormat("#,##0").setHorizontalAlignment("right");

  if (profileColumns.length === 0) {
    var dataRange = sheet.getRange(dataStartRow, 1, Math.max(rows.length, 1), numCols);
    var cfRules = [
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$I' + dataStartRow + '="PAID"').setBackground("#dcfce7").setRanges([dataRange]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$I' + dataStartRow + '="FUNDED"').setBackground("#dbeafe").setRanges([dataRange]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$I' + dataStartRow + '="PENDING"').setBackground("#fef9c3").setRanges([dataRange]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$I' + dataStartRow + '="SKIPPED"').setBackground("#f3f4f6").setRanges([dataRange]).build()
    ];
    sheet.setConditionalFormatRules(cfRules);
  }

  var widths = profileColumns.length > 0
    ? profileColumns.map(function (column) { return column.field === "note" ? 260 : (column.field === "amount" ? 130 : 170); })
    : [48, 170, 120, 170, 150, 140, 130, 240, 95, 260];
  for (var c = 0; c < widths.length; c++) {
    sheet.setColumnWidth(c + 1, widths[c]);
  }

  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    status: "ok",
    action: "batch_sync",
    tab: tabName,
    cycle_month: cycleMonth,
    count: rows.length,
    total_amount: totalAmount
  })).setMimeType(ContentService.MimeType.JSON);
}
