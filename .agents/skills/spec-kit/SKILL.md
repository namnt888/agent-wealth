---
name: spec-kit
description: Spec-Kit execution loop for agent-wealth (SPEC -> PLAN -> TASKS -> Implement -> Verify -> Stop-and-Review Gate).
---

# Spec-Kit Workflow (`agent-wealth`)

Every Milestone/Sprint MUST execute in order:

1. **Read** `.specify/constitution.md`, `.specify/ROADMAP.md`, and the active Sprint's `SPEC.md`.
2. **Plan & Task** — ensure `PLAN.md` and `TASKS.md` exist with strict file ownership and `[P]` markers for parallelizable Swarm slices.
3. **Implement** — stay strictly inside declared owned files on a feature branch (`feat/mX-...`). Never push directly to `main`.
4. **Verify** — write unit tests (+ integration / Playwright E2E tests as required). Run `pnpm check` (and `pnpm test:e2e` when UI changes). Fix every failure before reporting.
5. **Commit & Stop for Review** — commit only scoped files, push the branch, report commit SHA + test evidence + remaining risks, and **STOP for user review** before starting the next Milestone/Sprint.
