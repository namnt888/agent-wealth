/**
 * Track 3A — Free Gmail Bank Email Auto-Capture Poller
 *
 * Script Properties required (set in Apps Script UI — NEVER hardcode):
 * - AGENT_WEALTH_API_URL: e.g. https://agent-wealth.vercel.app
 * - API_WRITE_TOKEN: Bearer token (dryRun=true by default for safe previews)
 * - SOURCE_LABEL: default "finance-bank-alert"
 * - DONE_LABEL: default "finance-captured"
 */
function pollBankAlertEmails() {
  var props = PropertiesService.getScriptProperties();
  var apiUrl = String(props.getProperty("AGENT_WEALTH_API_URL") || "").replace(/\/+$/, "");
  var token = String(props.getProperty("API_WRITE_TOKEN") || "");
  if (!apiUrl || !token) {
    throw new Error("Missing AGENT_WEALTH_API_URL or API_WRITE_TOKEN in Script Properties.");
  }

  var sourceLabelName = props.getProperty("SOURCE_LABEL") || "finance-bank-alert";
  var doneLabelName = props.getProperty("DONE_LABEL") || "finance-captured";
  var doneLabel = GmailApp.getUserLabelByName(doneLabelName) || GmailApp.createLabel(doneLabelName);

  var query = "label:" + sourceLabelName + " -label:" + doneLabelName;
  var threads = GmailApp.search(query, 0, 20);
  var processed = 0;

  for (var t = 0; t < threads.length; t++) {
    var thread = threads[t];
    var messages = thread.getMessages();
    var allHandled = true;

    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      var parsed = parseBankEmailAlert_({
        messageId: msg.getId(),
        sender: msg.getFrom(),
        subject: msg.getSubject(),
        body: msg.getPlainBody(),
      });

      if (parsed.dropped) {
        Logger.log("Dropped %s (%s)", parsed.idempotencyKey, parsed.reason);
        continue;
      }

      var verb = parsed.direction === "income" ? "thu" : "chi";
      var promptParts = [
        verb,
        String(parsed.amountVnd),
        "tài khoản",
        parsed.bank,
      ];
      if (parsed.merchant) promptParts.push("tại " + parsed.merchant);
      if (parsed.occurredAt) promptParts.push("ngày " + parsed.occurredAt);

      var response = UrlFetchApp.fetch(apiUrl + "/api/v1/intent", {
        method: "post",
        contentType: "application/json",
        headers: {
          Authorization: "Bearer " + token,
        },
        payload: JSON.stringify({
          prompt: promptParts.join(" "),
          dryRun: true,
          idempotencyKey: parsed.idempotencyKey,
        }),
        muteHttpExceptions: true,
      });

      var code = response.getResponseCode();
      if (code >= 200 && code < 300) {
        processed++;
      } else {
        Logger.log("API error %s for %s: %s", code, parsed.idempotencyKey, response.getContentText());
        allHandled = false;
      }
    }

    if (allHandled) {
      thread.addLabel(doneLabel);
    }
  }

  Logger.log("pollBankAlertEmails done: %s messages sent.", processed);
  return { processed: processed, threads: threads.length };
}
