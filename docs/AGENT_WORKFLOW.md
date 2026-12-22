# Shared Development-Agent Workflow

This repository is developed collaboratively across alternating AI development agents (such as OpenAI Codex and Google Antigravity) under the direction of the project owner. Both agents work on the same codebase, follow the same architecture, and maintain shared documentation as the project's single source of truth.

## Core Rules

1. **Single shared codebase and architecture**: Work on the existing `website/`, `backend/`, `shared/`, `admin/`, and `docs/` directories. Do not recreate the project, replace working technologies, or redesign approved pages unless explicitly instructed.
2. **Documentation and source code as truth**: Read `docs/DEVELOPMENT_STATUS.md`, `docs/AGENT_HANDOVER.md`, and the relevant phase/architecture docs before making any changes. Verify all claims against actual files and command outputs.
3. **Single active writer**: Only one development agent should actively modify the same working files at a time.
4. **Preserve prior work**: Preserve all previously approved functionality, visual design, database records, and existing uncommitted changes. Never reset, discard, overwrite, or revert another development agent's work.
5. **Strict phase scope**: Implement only the currently assigned phase. Do not automatically implement subsequent phases or unapproved features.
6. **Database safety**: Never run destructive database operations (`prisma migrate reset`, `DROP`, `TRUNCATE`, or unreviewed data deletions). Review generated migration SQL and verify affected records before and after any schema migration.
7. **Credential and secret hygiene**: Keep all database credentials and secrets server-side. Never print environment variable values, secrets, or connection credentials in terminal output, code, or documentation.
8. **Verify before reporting**: Run `npm run lint`, `npm run typecheck`, production builds, database/catalogue verification, and responsive browser verification where applicable before reporting completion. Report actual observed results only.
9. **Update shared documentation**: Update `docs/AGENT_HANDOVER.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/CHANGELOG.md`, and affected technical/requirement documents after each implementation.
10. **Record blockers and limitations**: Explicitly document unresolved issues, unverified product/company facts, environment constraints (such as missing Git metadata), and deferred work.
11. **Approval gates**: Await explicit owner approval before proceeding to the next phase or deploying to production. Do not mark a phase as formally approved until the owner has confirmed approval.

## Handover Protocol

Before starting work:
- Read `AGENTS.md`, `README.md`, `docs/AGENT_WORKFLOW.md`, `docs/AGENT_HANDOVER.md`, and `docs/DEVELOPMENT_STATUS.md`.
- Inspect the workspace, Git status/history (if available), dependency versions, and Prisma migration status.

Before finishing a task:
- Run all required lint, typecheck, build, database, and visual checks.
- Save visual previews in `docs/previews/` with phase-prefixed filenames.
- Update `docs/AGENT_HANDOVER.md` with accurate status (`Implemented`, `Technically verified`, `Awaiting visual approval`, or `Formally approved`), changed files, database changes, verification results, known issues, and next planned phase.
