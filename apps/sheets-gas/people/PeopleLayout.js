/** Finance OS - Person Debt Sheet: layout setup/migration, bank+QR display, array formulas.
 * Deployed with Code.js + FinanceCommon.js + other people/*.js in one Apps Script project. */

// ---------------------------------------------------------------------------
// Setup — runs EVERY time to ensure headers + summary exist
// ---------------------------------------------------------------------------

function ensureSetup(sheet) {
  // Guarantee enough columns for the hidden Src/SortKey helpers (P/Q = 16/17).
  // Without this, writing P1:Q1 on a narrow sheet throws and aborts setup.
  if (sheet.getMaxColumns() < COL_SORTKEY) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), COL_SORTKEY - sheet.getMaxColumns());
  }

  // Migrate legacy layouts → v19 (Recon@K, gap L, summary M:O, Src@P hidden, SortKey@Q hidden)
  migrateLegacyLayout(sheet);

  // Kill any stray summary from old layouts BEFORE writing the P1:Q1 helper
  // headers, so the clear can't wipe them. Rows 1-5 only (summary);
  // bank/QR live at M6 / M7:O18 and are untouched.
  // v23 BUGFIX: clear ONLY M..O + the single P1 label cell. The previous
  // M1:P5 range wiped P2:P5 — the Src values of the top data rows (rows
  // sorted to the top, e.g. subscription txns) — on EVERY ensureSetup call
  // (fetch_recon, INSERT/UPDATE, debug), making col D/Shop vanish permanently.
  sheet.getRange("M1:O5").clearContent().clearFormat();
  sheet.getRange("P1").clearContent(); // stray "Value" label from legacy N:P summary

  // === HEADER ROW (always rewrite to pick up new layout) ===
  var headers = ["ID", "Type", "Date", "Shop", "Notes", "Amount", "% Back", "đ Back", "Σ Back", "Final Price", "Recon"];
  sheet.getRange("A1:C1").setValues([headers.slice(0, 3)]);
  sheet.getRange("E1:H1").setValues([headers.slice(4, 8)]);
  sheet.getRange("K1").setValue(headers[10]);
  sheet.getRange("L1").clearContent();                     // L: thin gap
  sheet.getRange("P1:Q1").setValues([["Src", "SortKey"]]); // hidden helper columns
  sheet.setFrozenRows(1);

  // Hide A (ID), P (Src) and Q (SortKey); keep K (Recon) + L (gap) visible
  try { sheet.hideColumns(1); } catch (e) {}
  try { sheet.hideColumns(COL_SRC); } catch (e) {}
  try { sheet.hideColumns(COL_SORTKEY); } catch (e) {}
  try { sheet.showColumns(11, 2); } catch (e) {} // K, L

  // Always re-apply header style (in case sheet was manually edited)
  sheet.getRange("A1:K1")
    .setFontWeight("bold")
    .setFontSize(12)
    .setBackground("#4f46e5")
    .setFontColor("#FFFFFF")
    .setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // === CONDITIONAL FORMATTING — Type = "In" → green background for entire row ===
  var rules = sheet.getConditionalFormatRules();
  // Remove existing rules for column B to avoid duplicates
  var newRules = rules.filter(function(rule) {
    var ranges = rule.getRanges();
    return !ranges.some(function(range) {
      return range.getColumn() === 2;
    });
  });
  // Add new rule: if B column = "In", highlight entire row A2:K1000
  // Use custom formula to check column B value for each row
  var inRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$B2="In"')
    .setBackground('#dcfce7')
    .setRanges([sheet.getRange('A2:K1000')])
    .build();
  newRules.push(inRule);
  sheet.setConditionalFormatRules(newRules);

  // === COLUMN WIDTHS ===
  sheet.setColumnWidth(2, 50);   // B: Type
  sheet.setColumnWidth(3, 85);   // C: Date
  sheet.setColumnWidth(4, 80);   // D: Shop (compact)
  // E: Notes — auto-resize to fit content (see applyAllFormatting)
  sheet.setColumnWidth(6, 100);  // F: Amount
  sheet.setColumnWidth(7, 65);   // G: % Back
  sheet.setColumnWidth(8, 75);   // H: đ Back
  sheet.setColumnWidth(9, 85);   // I: Σ Back
  sheet.setColumnWidth(10, 100); // J: Final Price
  sheet.setColumnWidth(11, 150);      // K: Recon (visible)
  sheet.setColumnWidth(COL_GAP, 15);  // L: thin gap (15px, as before)
  sheet.setColumnWidth(COL_SRC, 100);     // P: Src (hidden)
  sheet.setColumnWidth(COL_SORTKEY, 60);  // Q: SortKey (hidden)

  // === ALIGNMENT ===
  // Center align for Type, Date, Shop columns
  sheet.getRange("B2:B1000").setHorizontalAlignment("center");
  sheet.getRange("C2:C1000").setHorizontalAlignment("center");
  sheet.getRange("D2:D1000").setHorizontalAlignment("center");
  // Right align for amount columns
  sheet.getRange("F2:F1000").setHorizontalAlignment("right");
  sheet.getRange("G2:G1000").setHorizontalAlignment("right");
  sheet.getRange("H2:H1000").setHorizontalAlignment("right");
  sheet.getRange("I2:I1000").setHorizontalAlignment("right");
  sheet.getRange("J2:J1000").setHorizontalAlignment("right");
  // Recon column — wrap long text
  sheet.getRange("K2:K1000").setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);

  // === NUMBER FORMATS ===
  sheet.getRange("C2:C1000").setNumberFormat("dd-MM");
  sheet.getRange("F2:F1000").setNumberFormat("#,##0");
  sheet.getRange("G2:G1000").setNumberFormat("#,##0.0##");
  sheet.getRange("H2:H1000").setNumberFormat("#,##0");
  sheet.getRange("I2:I1000").setNumberFormat("#,##0");
  sheet.getRange("J2:J1000").setNumberFormat("#,##0");

  // === DEFAULT FONT ===
  sheet.getRange("A1:Z1000").setFontSize(12);

  // === SUMMARY TABLE — M:O (stray old copies already cleared near the top) ===
  sheet.getRange("M1:O1").setValues([["No.", "Summary", "Value"]]);
  sheet.getRange("M2:N2").setValues([[1, "In (Gross)"]]);
  sheet.getRange("M3:N3").setValues([[2, "Out (Gross)"]]);
  sheet.getRange("M4:N4").setValues([[3, "Total Back"]]);
  sheet.getRange("M5:N5").setValues([[4, "Remains"]]);

  // Always re-apply summary formulas (they may break on manual edits)
  sheet.getRange("O2").setFormula('=SUMIFS(F:F;B:B;"In") * -1');
  sheet.getRange("O3").setFormula('=SUMIFS(F:F;B:B;"Out")');
  sheet.getRange("O4").setFormula("=SUM(I:I)");
  sheet.getRange("O5").setFormula("=SUM(J:J)");

  // Summary borders (M2:O7) & Number format (O2:O5)
  sheet.getRange("M2:O7").setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID);
  sheet.getRange("O2:O5").setNumberFormat("#,##0");
  sheet.getRange("M5:O5").setBackground("#fce7f3").setFontWeight("bold");

  // Summary header style — ALWAYS
  sheet.getRange("M1:O1")
    .setFontWeight("bold")
    .setFontSize(12)
    .setBackground("#4f46e5")
    .setFontColor("#FFFFFF")
    .setBorder(true, true, true, true, true, true, "#000000", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  sheet.setColumnWidth(COL_SUMMARY, 50); // M: No.
  sheet.setColumnWidth(14, 100);          // N: Summary
  sheet.setColumnWidth(15, 100);          // O: Value

  // === BANK INFO (M6) + QR IMAGE (M7:O18) — written by doPost ===
  // Bank info is written by applyBankInfoDisplay when record has sheet_bank_info

  // Re-apply array formulas so D:Shop reads the (possibly migrated) Q:Src column
  applyArrayFormulas(sheet);
}

/**
 * Migrate older layouts to v19 (data A:K, gap L, summary M:O, Src P, SortKey Q).
 * Marker-independent: locates the "Src" header wherever it currently lives and
 * moves it (+ its SortKey neighbour) to the canonical P/Q.
 *   - v14:      Src@K(11), SortKey@L(12)
 *   - v15/v16:  Src@L(12), SortKey@M(13)
 *   - v17/v18:  Src@Q(17), SortKey@R(18) — also relocates bank/QR from N:P → M:O
 *   - v19:      already at P(16)/Q(17) → no-op
 */

/**
 * Migrate older layouts to v19 (data A:K, gap L, summary M:O, Src P, SortKey Q).
 * Marker-independent: locates the "Src" header wherever it currently lives and
 * moves it (+ its SortKey neighbour) to the canonical P/Q.
 *   - v14:      Src@K(11), SortKey@L(12)
 *   - v15/v16:  Src@L(12), SortKey@M(13)
 *   - v17/v18:  Src@Q(17), SortKey@R(18) — also relocates bank/QR from N:P → M:O
 *   - v19:      already at P(16)/Q(17) → no-op
 */

function migrateLegacyLayout(sheet) {
  var hdrAt = function (col) {
    try { return String(sheet.getRange(1, col).getValue()).trim(); } catch (e) { return ""; }
  };

  if (hdrAt(COL_SRC) === "Src") return; // already canonical (v19)

  var srcCol = 0, sortCol = 0;
  if (hdrAt(11) === "Src") { srcCol = 11; sortCol = 12; }       // v14
  else if (hdrAt(12) === "Src") { srcCol = 12; sortCol = 13; }  // v15/v16
  else if (hdrAt(17) === "Src") { srcCol = 17; sortCol = 18; }  // v17/v18
  else return; // nothing to migrate

  var last = getLastDataRow(sheet);
  var n = last >= 2 ? last - 1 : 0;
  if (n > 0) {
    var srcVals = sheet.getRange(2, srcCol, n, 1).getValues();
    var sortVals = sheet.getRange(2, sortCol, n, 1).getValues();
    sheet.getRange(2, COL_SRC, n, 1).setValues(srcVals);      // P: Src
    sheet.getRange(2, COL_SORTKEY, n, 1).setValues(sortVals); // Q: SortKey
    sheet.getRange(2, srcCol, n, sortCol - srcCol + 1).clearContent(); // clear old helper cols
  }

  // v17/v18 kept bank info at N6 + QR at N7:P18. Canonical is now M6 / M7:O18.
  // MOVE them across (don't just delete) so the bank/QR display survives the
  // layout change even before the next DB sync re-applies it.
  if (srcCol === 17) {
    var bankF = "";
    try { bankF = sheet.getRange("N6").getFormula() || String(sheet.getRange("N6").getValue() || ""); } catch (e) {}
    var qrF = "";
    try { qrF = sheet.getRange("N7").getFormula() || ""; } catch (e) {}

    try { sheet.getRange("N7:P18").breakApart(); } catch (e) {}
    sheet.getRange("N6:P18").clearContent();
    try { sheet.getRange("N6:P18").clearFormat(); } catch (e) {}

    if (bankF) {
      var bankTarget = sheet.getRange("M6");
      if (bankF.charAt(0) === "=") bankTarget.setFormula(bankF); else bankTarget.setValue(bankF);
      try {
        bankTarget.setBackground("#FFF9C4")
          .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW)
          .setVerticalAlignment("top");
      } catch (e) {}
    }
    if (qrF && qrF.indexOf("IMAGE") !== -1) {
      sheet.getRange("M7").setFormula(qrF);
      try { sheet.getRange("M7:O18").merge(); } catch (e) {}
      sheet.getRange("M7:O18").setVerticalAlignment("middle");
      sheet.getRange("M7:O18").setHorizontalAlignment("center");
    }
  }
}

/**
 * Apply bank info display based on person's show_bank_account / show_qr_image toggles.
 * Clears cells when toggles are off.
 */

/**
 * Apply bank info display based on person's show_bank_account / show_qr_image toggles.
 * Clears cells when toggles are off.
 */

function applyBankInfoDisplay(sheet, record) {
  var showBank = record.sheet_show_bank_account;
  var showQr = record.sheet_show_qr_image;
  var bankInfo = record.sheet_bank_info;
  var qrImg = record.sheet_full_img;

  if (showBank && bankInfo) {
    sheet.getRange("M6").setFormula('="' + bankInfo + ' " & TEXT(O5;"0")');
    sheet.getRange("M6").setBackground("#FFF9C4");
    sheet.getRange("M6").setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
    sheet.getRange("M6").setVerticalAlignment("top");
    sheet.setColumnWidth(COL_SUMMARY, 50);
  } else {
    sheet.getRange("M6").clearContent();
    sheet.getRange("M6").setBackground(null);
  }

  // Clear QR area
  sheet.getRange("M7:O18").clearContent();

  if (showQr && qrImg) {
    sheet.getRange("M7").setFormula('=IMAGE("' + qrImg + '"; 1)');
    // Merge M7:O18 và center align
    try { sheet.getRange("M7:O18").merge(); } catch(e) {}
    sheet.getRange("M7:O18").setVerticalAlignment("middle");
    sheet.getRange("M7:O18").setHorizontalAlignment("center");
  }
}

function applyArrayFormulas(sheet) {
  var formulas = [
    { header: "D1", label: "Shop", output: "D2:D1000", formula:
    '={"Shop"; ARRAYFORMULA(IF(P2:P=""; ""; LET(' +
    'mappedRaw; IFERROR(VLOOKUP(TRIM(P2:P); Shop!A:B; 2; FALSE); ""); ' +
    'mapped; IF(mappedRaw=""; TRIM(P2:P); mappedRaw); ' +
    'IF(LEFT(mapped; 4)="http"; IMAGE(mapped; 1); mapped))))}' },
    { header: "I1", label: "Σ Back", output: "I2:I1000", formula:
    '={"Σ Back"; ARRAYFORMULA(IF(F2:F=""; ""; (F2:F * G2:G / 100) + H2:H))}' },
    { header: "J1", label: "Final Price", output: "J2:J1000", formula:
    '={"Final Price"; ARRAYFORMULA(IF(F2:F=""; ""; IF(B2:B="In"; (-F2:F) + I2:I; F2:F - I2:I)))}' }
  ];
  for (var i = 0; i < formulas.length; i++) {
    var definition = formulas[i];
    var formulaCell = sheet.getRange(definition.header);
    if (formulaCell.getFormula() === definition.formula && formulaCell.getDisplayValue() === definition.label) continue;
    sheet.getRange(definition.output).clearContent();
    formulaCell.setFormula(definition.formula);
  }
}
