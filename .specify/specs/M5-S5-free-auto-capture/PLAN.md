# PLAN — M5-S5: Free Auto-Capture (Gmail GAS 3A + Android NotificationListener APK 2)

> Branch: `feat/m5-free-auto-capture` (from `main`)

## Architecture Decisions
1. **Defense-in-Depth OTP/CVV/PIN Drop Filter:**
   - Regex `/\b(OTP|mã\s*xác\s*thực|verification\s*code|CVV|CVC|PIN|mật\s*khẩu)\b/i` runs **both** on-device (Android Kotlin `NotificationFilter.kt`) **and** server-side (`POST /api/webhooks/android-noti`, `apps/gmail-capture-gas/BankParsers.js`) so sensitive codes never leave the device or reach LLM/DB.
2. **Scoped Authentication & Replay Protection:**
   - `ANDROID_NOTI_WEBHOOK_SECRET` (new optional secret in `.env.example` & `infra/vercel/env.vercel.template`).
   - Requests must send `X-Webhook-Timestamp` (epoch seconds, within `[-300s, +60s]`) and `X-Webhook-Signature` (`hex(HMAC-SHA256("${timestamp}.${rawBody}", secret))`), verified via `crypto.timingSafeEqual`. Fails closed with `401` when secret is unset or invalid.
   - Rate-limit bucket: `webhook` (120 req / 60s).
3. **Strict Idempotency:**
   - Gmail track uses `idempotencyKey = "gmail:" + message.getId()`.
   - Android track uses `idempotencyKey = "android:" + sha256(pkg + "|" + postTimeBucket + "|" + normalizedText).slice(0, 24)`.
4. **Track 3A (Gmail GAS) Zero-Cost Polling:**
   - User creates a Gmail filter matching official bank alert sender addresses → applies label `finance-bank-alert`.
   - Time-driven trigger runs `pollBankAlertEmails()` every 5 minutes, skips already-labeled `finance-captured` threads, parses amount/card/direction/merchant deterministically, POSTs to `AGENT_WEALTH_API_URL/api/v1/txns` (or `/api/v1/intent` draft mode when ambiguous), and labels `finance-captured`.
5. **Track 2 (Minimal Kotlin APK):**
   - Zero `READ_SMS`, zero `INTERNET` payload logging, zero third-party analytics SDKs.
   - Reads `apiUrl` and `webhookSecret` from encrypted Android `SharedPreferences` entered manually by the owner inside a minimal 1-screen settings Activity.
   - Uses `WorkManager` exponential backoff for transient network failures.

## Strict File Ownership
- `apps/gmail-capture-gas/{Code.js,BankParsers.js,appsscript.json,README.md}`
- `apps/gmail-capture-gas/test/bankParsers.test.ts` (or `tests/gmail-parsers.test.ts` runnable via root Vitest)
- `apps/web/src/app/api/webhooks/android-noti/route.ts`
- `apps/web/src/app/api/webhooks/android-noti/route.test.ts`
- `apps/android-noti-bridge/{README.md,build.gradle.kts,settings.gradle.kts,app/build.gradle.kts,app/src/main/AndroidManifest.xml,app/src/main/java/vn/agentwealth/notibridge/BankNotificationListener.kt,app/src/main/java/vn/agentwealth/notibridge/NotificationFilter.kt,app/src/main/java/vn/agentwealth/notibridge/WebhookUploader.kt,app/src/main/java/vn/agentwealth/notibridge/MainActivity.kt}`
- `.env.example` & `infra/vercel/env.vercel.template` (add `ANDROID_NOTI_WEBHOOK_SECRET` placeholder only)
- `infra/vercel/README.md` (document `/api/webhooks/android-noti`)
