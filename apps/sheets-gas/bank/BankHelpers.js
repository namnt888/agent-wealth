/** Finance OS - Bulk Payment Sheet: shared batch helpers (keys, hashing, columns).
 * Deployed with Code.js + FinanceCommon.js + other bank/*.js in one Apps Script project. */

function bankBatchKey(accountNumber, note) {
  var account = String(accountNumber || "").replace(/^'/, "").trim();
  var memo = String(note || "").trim();
  return account && memo ? account + "|" + memo : "";
}

/**
 * Canonical JSON + SHA-256 hex for prune confirmation (v35).
 * Must mirror the Worker exactly: `stableStringify` (sorted object keys,
 * array order preserved, `undefined` -> "null") from
 * `bridges/cloudflare-worker/src/core/canonical_json.mjs`, then SHA-256 hex
 * of the UTF-8 bytes. The Worker signs `before_hash` into the v2 review
 * token and sends it as `expected_before_hash`; GAS recomputes it from the
 * freshly-read `before` rows and refuses to delete on any mismatch
 * (`BATCH_SHEET_STALE_PREVIEW`), independent of the raw snapshot compare.
 */

/**
 * Canonical JSON + SHA-256 hex for prune confirmation (v35).
 * Must mirror the Worker exactly: `stableStringify` (sorted object keys,
 * array order preserved, `undefined` -> "null") from
 * `bridges/cloudflare-worker/src/core/canonical_json.mjs`, then SHA-256 hex
 * of the UTF-8 bytes. The Worker signs `before_hash` into the v2 review
 * token and sends it as `expected_before_hash`; GAS recomputes it from the
 * freshly-read `before` rows and refuses to delete on any mismatch
 * (`BATCH_SHEET_STALE_PREVIEW`), independent of the raw snapshot compare.
 */

function batchStableStringify(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(batchStableStringify).join(",") + "]";
  }
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ":" + batchStableStringify(value[key]);
    }).join(",") + "}";
  }
  return JSON.stringify(value === undefined ? null : value);
}

function batchSha256Hex(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    var hex = (b < 0 ? b + 256 : b).toString(16);
    return hex.length === 1 ? "0" + hex : hex;
  }).join("");
}

function batchBeforeHash(before) {
  return batchSha256Hex(batchStableStringify(before === undefined ? null : before));
}

function normalizeBatchAmount(value) {
  return String(value || "").replace(/[\s,.]/g, "").replace(/^'/, "").trim();
}

function sheetColumnNumber(column, fallback) {
  var letters = String(column.col || "").trim().toUpperCase();
  if (!letters) return fallback || 1;
  var number = 0;
  for (var i = 0; i < letters.length; i++) {
    number = number * 26 + (letters.charCodeAt(i) - 64);
  }
  return number;
}

function sheetFieldColumn(columns, field) {
  var column = columns.find(function (entry) { return entry.field === field; });
  return column ? sheetColumnNumber(column, columns.indexOf(column) + 1) : 0;
}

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
