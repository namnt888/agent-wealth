# TASKS — M5-S5: Free Auto-Capture

- [ ] Read `AGENTS.md`, `.specify/constitution.md`, `SPEC.md`, and `PLAN.md`
- [ ] `[P]` Create `apps/web/src/app/api/webhooks/android-noti/route.ts` with HMAC-SHA256 + timestamp replay guard + server-side OTP/CVV/PIN drop filter + idempotent intent/txn dispatch
- [ ] `[P]` Add `apps/web/src/app/api/webhooks/android-noti/route.test.ts` covering 401 auth fail-closed, replay rejection, OTP drop (`202`), valid credit/debit noti, and duplicate idempotency
- [ ] `[P]` Create `apps/gmail-capture-gas/{appsscript.json,BankParsers.js,Code.js,README.md}` with anonymized VCB/VIB/Shinhan/VPBank/MBB parsers and `finance-captured` labeling
- [ ] `[P]` Add Vitest parser tests covering anonymized email bodies (plus OTP email rejection)
- [ ] `[P]` Scaffold `apps/android-noti-bridge/` minimal Kotlin `NotificationListenerService` (~150 LOC core) with package allowlist, on-device OTP drop, WorkManager retry, and zero `READ_SMS`
- [ ] Update `.env.example`, `infra/vercel/env.vercel.template`, and `infra/vercel/README.md` with `ANDROID_NOTI_WEBHOOK_SECRET` placeholder
- [ ] Run `pnpm check && pnpm --filter @agent-wealth/web build` (0 errors, 0 warnings)
- [ ] Commit cleanly on `feat/m5-free-auto-capture` and push to `origin/feat/m5-free-auto-capture` (NO merge to `main`)
