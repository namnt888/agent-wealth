#!/usr/bin/env bash
# Deploy one Apps Script target from apps/sheets-gas (manual/workflow_dispatch only).

set -euo pipefail

if [[ "$#" -ne 4 ]]; then
  echo "Usage: $0 <target> <script-id> <deployment-id> <github-sha>" >&2
  exit 2
fi

TARGET="$1"
SCRIPT_ID="$2"
DEPLOYMENT_ID="$3"
GITHUB_SHA="$4"
if [[ -z "$TARGET" || -z "$SCRIPT_ID" || -z "$DEPLOYMENT_ID" || -z "$GITHUB_SHA" ]]; then
  echo "Target, script ID, deployment ID, and commit SHA are required." >&2
  exit 2
fi

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
REPO_ROOT="$(cd "$SOURCE_DIR/../.." && pwd -P)"
TMP_DIR="$(mktemp -d)"
TMP_DIR="$(cd "$TMP_DIR" && pwd -P)"
trap 'rm -rf "$TMP_DIR"' EXIT

GAS_DIR="$TMP_DIR/gas-sheet"
AUTH_FILE="$TMP_DIR/.clasprc.json"
CLASP_PROJECT="$GAS_DIR/.clasp.json"
mkdir -p "$GAS_DIR"

# Target-specific file set: each project receives only its own domain code.
case "$TARGET" in
  MBB|VIB|VPB)
    DOMAIN_DIR="$SOURCE_DIR/bank" ;;
  *)
    DOMAIN_DIR="$SOURCE_DIR/people" ;;
esac

cp "$SOURCE_DIR/Code.js" "$SOURCE_DIR/FinanceCommon.js" \
  "$DOMAIN_DIR"/*.js "$SOURCE_DIR/appsscript.json" "$GAS_DIR/"

if [[ -n "${CLASP_CREDENTIALS_JSON:-}" ]]; then
  printf '%s' "$CLASP_CREDENTIALS_JSON" > "$AUTH_FILE"
elif [[ -f "$HOME/.clasprc.json" ]]; then
  cp "$HOME/.clasprc.json" "$AUTH_FILE"
else
  echo "::error::Missing CLASP_CREDENTIALS_JSON secret or ~/.clasprc.json."
  exit 1
fi
chmod 600 "$AUTH_FILE"

SCRIPT_ID="$SCRIPT_ID" CLASP_PROJECT="$CLASP_PROJECT" node -e '
  const fs = require("node:fs");
  fs.writeFileSync(
    process.env.CLASP_PROJECT,
    JSON.stringify({ scriptId: process.env.SCRIPT_ID, rootDir: "." }, null, 2),
  );
'

CLASP_BIN="$REPO_ROOT/node_modules/.bin/clasp"
if [[ ! -x "$CLASP_BIN" ]]; then
  echo "::error::clasp binary not found at $CLASP_BIN (install @google/clasp@3.4.1 locally)."
  exit 1
fi

# Replace the full remote file set so removed/other-domain files are never left behind.
AUTH_FILE="$AUTH_FILE" SCRIPT_ID="$SCRIPT_ID" GAS_DIR="$GAS_DIR" node - <<'NODE'
  const fs = require("node:fs");
  const path = require("node:path");
  const auth = JSON.parse(fs.readFileSync(process.env.AUTH_FILE, "utf8"));
  const tok = (auth.tokens && auth.tokens.default) || {};
  async function accessToken() {
    if (tok.access_token && Number(tok.expiry_date || 0) > Date.now() + 60000) return tok.access_token;
    const body = new URLSearchParams({
      client_id: tok.client_id,
      client_secret: tok.client_secret,
      refresh_token: tok.refresh_token,
      grant_type: "refresh_token",
    });
    const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body });
    if (!res.ok) throw new Error("token refresh failed: " + res.status);
    return (await res.json()).access_token;
  }
  const dir = process.env.GAS_DIR;
  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith(".js") || f === "appsscript.json")
    .map((f) => ({
      name: f === "appsscript.json" ? "appsscript" : path.basename(f, ".js"),
      type: f === "appsscript.json" ? "JSON" : "SERVER_JS",
      source: fs.readFileSync(path.join(dir, f), "utf8"),
    }));
  (async () => {
    const token = await accessToken();
    const res = await fetch(`https://script.googleapis.com/v1/projects/${process.env.SCRIPT_ID}/content`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ files }),
    });
    if (!res.ok) throw new Error("content update failed: " + res.status + " " + (await res.text()).slice(0, 300));
    console.log("Pushed " + files.length + " files: " + files.map((f) => f.name).join(", "));
  })().catch((err) => { console.error(err.message); process.exit(1); });
NODE

cd "$GAS_DIR"
VERSION_LABEL="GAS v40 $TARGET $GITHUB_SHA"
"$CLASP_BIN" --auth "$AUTH_FILE" --project "$CLASP_PROJECT" create-version "$VERSION_LABEL" >/dev/null

VERSIONS_OUTPUT="$("$CLASP_BIN" --json --auth "$AUTH_FILE" --project "$CLASP_PROJECT" versions)"
VERSION_NUMBER="$(printf '%s\n' "$VERSIONS_OUTPUT" | VERSION_LABEL="$VERSION_LABEL" node -e '
  let input = "";
  process.stdin.on("data", (chunk) => input += chunk);
  process.stdin.on("end", () => {
    const versions = JSON.parse(input);
    const matches = versions.filter((v) =>
      v.description === process.env.VERSION_LABEL &&
      Number.isSafeInteger(v.versionNumber) &&
      v.versionNumber > 0
    );
    if (matches.length === 0) {
      console.error(`Could not find created Apps Script version: ${process.env.VERSION_LABEL}`);
      process.exitCode = 1;
      return;
    }
    process.stdout.write(String(Math.max(...matches.map((v) => v.versionNumber))));
  });
')"

"$CLASP_BIN" --auth "$AUTH_FILE" --project "$CLASP_PROJECT" deploy \
  --versionNumber "$VERSION_NUMBER" \
  --deploymentId "$DEPLOYMENT_ID" \
  --description "GAS v40 $TARGET $GITHUB_SHA"

echo "Verifying $TARGET deployment..."
curl --fail --silent --show-error --location \
  "https://script.google.com/macros/s/${DEPLOYMENT_ID}/exec" |
  TARGET="$TARGET" node -e '
    let response = "";
    process.stdin.on("data", (chunk) => response += chunk);
    process.stdin.on("end", () => {
      const payload = JSON.parse(response);
      if (payload.version !== 40) {
        console.error(`Expected GAS v40, received ${payload.version ?? "unknown"}`);
        process.exitCode = 1;
        return;
      }
      console.log(`Verified ${process.env.TARGET}: version ${payload.version}`);
    });
  '
