/** Finance OS - Bulk Payment / Auto-Pay Batch Sheet Sync & Prune (MBB / VIB / VPB).
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project.
 * Depends on: appendFlowLog (FinanceCommon.js); routed from Code.js routeSheetRequest on type=BATCH_SYNC.
 * Template phase helpers live in BankTemplate*.js (same project). */

/**
 * Bulk Payment / Auto-Pay Batch Sheet Sync entry handler (domain: BATCH_SYNC).
 *
 * Domain split (v35): Person Debt Sheet Sync (FULL_SYNC/FULL_SYNC_YEAR/
 * INSERT/UPDATE/DELETE/settings) lives in `handleSheetRequest` below, while
 * every Bulk Payment flow (`BATCH_SYNC` on `eMB_BulkPayment`, incl. prune
 * preview/confirm) is routed here into `handleBatchSync`. The two domains
 * share ONLY low-level helpers (script lock, Flow Log append); their business
 * logic is fully separate so a change to one flow cannot break the other.
 * Read-only prune previews never write Flow Logs (see `readOnlyPreview`).
 */

function sortBatchRecords(records) {
  if (!Array.isArray(records) || records.length <= 1) return records;
  return records.slice().sort(function (a, b) {
    var dueA = String((a && (a.due_date || a.dueDate)) || '').trim();
    var dueB = String((b && (b.due_date || b.dueDate)) || '').trim();
    if (dueA && dueB && dueA !== dueB) {
      return dueA < dueB ? -1 : 1;
    }
    if (dueA && !dueB) return -1;
    if (!dueA && dueB) return 1;
    var amtA = Number((a && a.amount) || 0);
    var amtB = Number((b && b.amount) || 0);
    if (!isFinite(amtA)) amtA = 0;
    if (!isFinite(amtB)) amtB = 0;
    return amtB - amtA;
  });
}

function handleBatchSheetRequest(e) {
  var lock = LockService.getScriptLock();
  var readOnlyPreview = false;
  if (!lock.tryLock(30000)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Server busy" })).setMimeType(ContentService.MimeType.JSON);
  }
  try {
    var payload = JSON.parse(e.postData.contents);
    var record = payload.record || {};
    if (Array.isArray(record.records) && record.records.length > 1) {
      record.records = sortBatchRecords(record.records);
    }
    readOnlyPreview = record && record.prune_only === true && record.preview_only === true;
    var logRows = record && record.records ? record.records.length : 0;
    if (!readOnlyPreview) appendFlowLog('db_sync', 'ok', 'BATCH_SYNC sync rows=' + logRows);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    return handleBatchSync(ss, record);
  } catch (err) {
    if (!readOnlyPreview) appendFlowLog('db_sync', 'fail', String(err && err.message ? err.message : err).slice(0, 400));
    return ContentService.createTextOutput(JSON.stringify({ error: err.message })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
