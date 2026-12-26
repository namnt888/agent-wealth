/**
 * Finance OS - shared helpers for Person Debt Sheet and Bulk Payment Sheet sync
* Version: 40 (v40: bound batch scan by getLastRow, skip redundant Flow Logs getSheets() & unchanged indexCol writes) 
  * Last Updated: 2026-12-10 | v38: generic FULL_SYNC now respects data_start_row from profile, only clears from data_start_row downward preserving header rows above; template prefill/orphan rows cross-checked against synced items before deletion so real rows shift up correctly. VPB excluded (preserve-in-place).
 * Features: INSERT/UPDATE/DELETE/FULL_SYNC/FULL_SYNC_YEAR, auto-sort (slot-aware), bank info, QR image, toast
 * LAYOUT: A-K (data + Recon K, always visible), L (thin 15px gap), M-O (summary — fixed), P/Q (hidden helpers)
 * A: ID (Hidden) | B: Type | C: Date (dd-MM) | D: Shop (ARRAYFORMULA from P/Src) | E: Notes
 * F: Amount | G: % Back | H: đ Back | I: Σ Back | J: Final | K: Recon (VISIBLE) | L: gap(15) |
 * M: No. | N: Summary | O: Value | P: Src (Hidden) | Q: SortKey (Hidden)
 */

// ---------------------------------------------------------------------------
// Column layout (v19) — single source of truth
// ---------------------------------------------------------------------------
var COL_SRC = 16;      // P: Src (hidden) — feeds D: Shop ARRAYFORMULA
var COL_SORTKEY = 17;  // Q: SortKey (hidden) — [SMART SORT] numeric slot
var DATA_MAIN_COLS = 11; // A..K
var COL_GAP = 12;      // L: thin gap (15px)
var COL_SUMMARY = 13;  // M: summary block start (M:O)
var FLOW_LOGS_TAB = "Flow Logs"; // diagnostic trail (written by appendFlowLog)

// Existing installable trigger references this; no-op kept in shared file.
function handleSpreadsheetChange(e) {
  // no-op: existing trigger references this; safe to ignore
}


// ---------------------------------------------------------------------------
// Config — app base URL (public, non-secret). Override per-sheet via Script
// Property `APP_URL` if you run against a different deployment.
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Stub — prevents "Script function not found" error from stale triggers
// ---------------------------------------------------------------------------


function appendFlowLog(action, status, detail) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var logSheet = ss.getSheetByName(FLOW_LOGS_TAB);
    if (!logSheet) {
      var logTabs = ss.getSheets().map(function (s) { return s.getName(); });
      logSheet = ss.insertSheet(FLOW_LOGS_TAB, logTabs.length);
      logSheet.getRange("A1:D1").setValues([["Time", "Action", "Status", "Detail"]]).setFontWeight("bold");
      logSheet.setFrozenRows(1);
      logSheet.setColumnWidth(1, 160);
      logSheet.setColumnWidth(2, 110);
      logSheet.setColumnWidth(3, 70);
      logSheet.setColumnWidth(4, 640);
    }
    var oneline = String(detail === null || detail === undefined ? "" : detail)
      .replace(/[\r\n]+/g, " ").trim();
    logSheet.appendRow([new Date(), action, status, oneline.slice(0, 400)]);
  } catch (logErr) {
    // never let logging break the flow itself
    try { SpreadsheetApp.getActive().toast('Log write failed: ' + logErr.message, 'Flow', 4); } catch (e2) {}
  }
}

/** Read last N log rows, newest first (for doGet?action=fetch_logs). */
function fetchFlowLogs(limit) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var logSheet = ss.getSheetByName(FLOW_LOGS_TAB);
  if (!logSheet) return [];
  var last = logSheet.getLastRow();
  if (last < 2) return [];
  var take = Math.min(limit, last - 1);
  var rows = logSheet.getRange(last - take + 1, 1, take, 4).getValues();
  var out = [];
  for (var i = rows.length - 1; i >= 0; i--) {
    out.push({ t: rows[i][0], action: rows[i][1], status: rows[i][2], msg: rows[i][3] });
  }
  return out;
}


function formatDate(isoStr) {
  if (!isoStr) return "";
  var parts = isoStr.split("T")[0].split("-");
  if (parts.length === 3) {
    return parts[2] + "-" + parts[1];
  }
  return isoStr.split("T")[0];
}

/**
 * [SMART SORT] Parse số thứ tự từ notes để sort theo số thay vì text.
 * Xử lý cả tiếng Việt có dấu (Đơn) và không dấu (Don), và các format:
 *   "Đơn 1 - shopee"  -> 1
 *   "Don 15 tiktok"   -> 15   (viết thiếu dấu vẫn bắt được)
 *   "Đơn Avakid"      -> Infinity (xuống cuối, không có số)
 * Dùng cho cả FULL_SYNC (sort JS) và INSERT/UPDATE/DELETE (sort theo cột ẩn M).
 */
