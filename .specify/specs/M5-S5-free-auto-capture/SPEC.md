# SPEC — M5-S5: Free Auto-Capture (Gmail GAS 3A + Android NotificationListener APK 2)

> Depends on **M2-S2** (API Gateway & `idempotencyKey`) and **M3-S3** (Webhook verification pattern).
> Zero paid MacroDroid subscription required.

## Goal
Replace expiring paid MacroDroid rules with two free, open, privacy-hardened bank alert capture tracks feeding `agent-wealth` via idempotent HTTPS API calls:
1. **Track 3A — Gmail Bank Email Auto-Capture (`apps/gmail-capture-gas/`):** Google Apps Script poller (1–5 min trigger) reading emails labeled `finance-bank-alert` (VCB, VIB, Shinhan, VPBank, MBB, TCB), sanitizing content, creating transactions or drafts via `POST /api/v1/txns` / `POST /api/v1/intent` with `idempotencyKey: "gmail:<messageId>"`, and applying label `finance-captured`.
2. **Track 2 — Minimal Android Kotlin `NotificationListenerService` APK (`apps/android-noti-bridge/`):** ~150-line Kotlin app strictly allowlisting banking package IDs, dropping OTP/CVV/PIN alerts **on-device** before any network call, queueing offline notifications safely, and POSTing HMAC-signed payloads to a new `POST /api/webhooks/android-noti` route in `apps/web`.

## Scope IN
- `apps/gmail-capture-gas/`: Apps Script source (`Code.js`, `BankParsers.js`, `appsscript.json`), manual setup guide for Gmail filters & `PropertiesService` secrets (`API_URL`, `API_WRITE_TOKEN`), and unit tests verifying parsers + sanitization + idempotency key format.
- `apps/web/src/app/api/webhooks/android-noti/route.ts`: New HMAC-SHA256 + timestamp replay-protected (`[-300s, +60s]`) webhook route with server-side secondary OTP/CVV/PIN rejection, dry-run draft mode support, and idempotency key `android:<notificationKeyHash>`.
- `apps/android-noti-bridge/`: Minimal Gradle + Kotlin Android project (~150 LOC core service) with package allowlist (`com.VCB`, `com.vn.vib.mobilebanking`, `com.shinhan.global.vn.bank`, `com.vnpay.vpbankonline`, `com.mbmobile`), on-device hard OTP/CVV/PIN drop filter, and WorkManager/SQLite retry queue.
- Zero hardcoded tokens, zero raw SQL, zero Live DB writes during automated tests.

## Scope OUT
- Play Store publishing / release signing keystore management.
- Reading non-banking notifications or SMS inbox permissions (`READ_SMS` forbidden).
- Auto-confirming ambiguous merchants or unknown cards (must return `clarify` / draft).

## Exit Criteria & Review Gate
- Server webhook route unit tests pass (invalid HMAC → `401`, expired timestamp → `401`, OTP/CVV text → `202 { dropped: true }`, valid bank noti → idempotent `submitTxn`/draft).
- GAS parser unit tests pass on anonymized fixtures for VCB, VIB, Shinhan, VPBank, MBB.
- Kotlin regex/allowlist logic documented and matches server-side guard.
- `pnpm check && pnpm --filter @agent-wealth/web build` exits `0` (0 errors, 0 warnings).
- Branch `feat/m5-free-auto-capture` pushed for PR review (**NO auto-merge to `main`**).
