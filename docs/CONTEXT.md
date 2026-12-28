# UIE ERP — CONTEXT (read first, every session)

Client: Unique Infra Engineers Pvt Ltd, Hyderabad. Developer: PNM Smart Solutions.
Authority: contract > approved proposal > client process statement > samples > CQ > PD/OQ.
Register: docs/REGISTER.md (next-free header). Patterns: docs/PATTERNS.md. Current task: docs/NEXT.md.

## Stack
apps/web — Next.js + TypeScript strict + Tailwind + shadcn/ui; frontend only, no DB access (PD-012). components/erp/ frozen;
all wording in config/terminology.ts; theme in config/theme.ts; pages fetch (container), components props-only (presenter).
apps/api — NestJS + TypeScript strict + Prisma 7 (PostgreSQL on Neon), long-running server. Service + mapper + <module>-errors.ts per module.
Audit Log written in the same transaction (PD-004). Numbers gapless via series lock (PD-003/041).
packages/contracts — Zod schemas (one file per entity) + permission codes, shared by web and api; web reads its built dist.
Auth: username/email + password, argon2id, sessions in PostgreSQL, httpOnly cookie (PD-028/029).
Access: scoped role assignments GLOBAL / COMPANY / PROJECT / SITE (PD-037).
Not in dev: Redis, worker, Docker, Nginx, file storage, email (PD-018, PD-020).

## Environments (PD-016, PD-019, PD-021)
Local: Windows 10, Node 22.23.3, pnpm 12.9.1, PowerShell (execution policy RemoteSigned), VS Code.
Repo folder = the one Genspark used. web :3000, api :3001. No Docker.
Secrets only in apps/api/.env (git-ignored). Never commit or paste connection strings.
Demo: web + api → two Hostinger Node.js apps (deploy from main; api app type Other, entry apps/api/dist/main.js; web app type Next.js) · DB → Neon.
Prod: one VM (private repo).
Browser always calls /api/* on the web origin; Next.js rewrites forward to API_BASE_URL.

## Scope — Phase A
In: Administration & platform (incl. Approval Workflows, PD-054), shared UI framework, Purchase, Stores,
Planning (WBS), Employee Master (PD-045), and only the masters these consume.
Later (Phase 1, not now): HR beyond Employee Master, Plant & Machinery, Subcontract, portals, purchase invoice
capture, Tally export, site returns/transfers/adjustments, dashboards, DPR.
Out (Phase 2 per proposal): tender, finance & accounting, client RA billing, real estate,
customer portal, live statutory integrations, advanced analytics.

## Menu (PD-023, PD-025)
Home · Purchase · Stores · Planning · Masters · HR · Administration.
No Approvals menu: approvals via notification bell + "Pending for my approval" on Home.
Every item, screen and action is shown only with its permission code.

## Rules (binding)
1. Never invent a requirement, field, key, prop, component or function name. Not in a file read this session (at the given commit SHA) → ask, or write UNREAD and stop.
2. Read the actual file at the given commit SHA before proposing a change. Can't read → say so, stop. File won't load → ask owner to paste it or Select-String output; large files in chunks.
3. Failed fetch twice / owner says file doesn't exist → change approach, don't ask again.
4. Numbers (PD, CQ, OQ, PDEF, CR) only from the REGISTER.md header; check the header against the last row of each section; retired numbers are never reused.
5. Business questions → OQ rows before code, each with a recommended option.
6. Every batch includes docs changes in the existing format.
7. Build errors: fix exactly those, from the real file; state which earlier instruction caused them.
8. Never commit client personal data (PDEF-048). Test data synthetic only.
9. Outside Phase A scope → propose a CR, don't build.
10. One step at a time. Status checkpoint (done / pending / next free numbers) every 2–3 replies.

## Working loop (PD-039 — manual, from G-05)
1. Owner creates branch dev/G-xx from main.
2. Claude gives COMPLETE files (full path, whole content) + exact commands. Owner pastes in VS Code;
   Copilot suggestions on those files are not accepted.
3. Owner runs pnpm typecheck, lint, test (and build when asked); pastes full error text back.
4. DB changes: `prisma migrate dev --create-only` first → owner sends SQL → Claude approves → apply.
5. Green + browser test OK → commit, push dev/G-xx, send SHA + CI # → Claude reviews at
   raw.githubusercontent.com/akv0305/UI_ERP_Dev_Repo/<sha>/<path> → next batch.
6. Group done → git merge --ff-only into main, push. One batch at a time.
From G-15: code by GenCode on dev/G-15 per docs/G-15-WBS-BOQ.md prompts; owner runs migrate/typecheck/lint/test/browser test and CI before the next prompt.
Long files: if Claude cannot read a whole file, it asks the owner for the needed sections (Select-String output) instead of guessing.

## On hold
PO print (OQ-132) · approval delegation (OQ-120/121) · PDEF-048 repo history.
