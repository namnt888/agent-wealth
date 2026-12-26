# TASKS — M6-S6: Standalone `finance-os-vault` Export & Vision Receipt OCR Draft API

- [ ] Read `AGENTS.md`, `.specify/constitution.md`, `SPEC.md`, and `PLAN.md`
- [ ] `[P]` Create `packages/llm/src/vision.ts` (Zod `OcrDraftSchema`, SHA-256 image fingerprint, STK internal-transfer matcher, provider-agnostic multimodal client interface)
- [ ] `[P]` Add `packages/llm/src/vision.test.ts` testing valid receipt/transfer extraction, STK match/mismatch, invalid amounts, and hash stability
- [ ] Export vision module from `packages/llm/src/index.ts`
- [ ] Create `apps/web/src/app/api/v1/ocr/draft/route.ts` (`POST`, Bearer auth, MIME/size guards, `confirm: false` always, duplicate `imageHash` detection)
- [ ] Add `apps/web/src/app/api/v1/ocr/draft/route.test.ts`
- [ ] `[P]` Create `infra/finance-os-vault/export-vault.sh` (supports `--dry-run`, copies Obsidian dashboards from read-only legacy path, strips `neon_snapshot.json`/`.py`/secrets) and update `infra/finance-os-vault/README.md`
- [ ] Run `pnpm check && pnpm --filter @agent-wealth/web build` (0 errors, 0 warnings)
- [ ] Commit cleanly on `feat/m6-vault-decouple-and-ocr` and push to `origin/feat/m6-vault-decouple-and-ocr` (NO merge to `main`)
