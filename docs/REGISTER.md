# REGISTER — next free: PD-058 · CQ-134 · OQ-180 · PDEF-051 · CR-003

## Decisions

| ID | Decision | Status |
| --- | --- | --- |
| PD-001 | (retired — demo is not a source) | RETIRED |
| PD-002 | Stack: Next.js, TS, Tailwind, shadcn/ui, PostgreSQL, Prisma | APPROVED |
| PD-003 | Numbering: series per company/docType/project?/FY; number taken in same transaction (SELECT…FOR UPDATE); drafts unnumbered | APPROVED |
| PD-004 | Audit: append-only event per write, same transaction; approved docs immutable; change = revision + re-approval | APPROVED (audit trail built G-04a) |
| PD-005 | Planning view computed from ledger per WBS node × item; recursive roll-up | APPROVED — built G-15 p6 (/planning/wbs-progress): BoQ vs indented / ordered / balance from documents, nothing stored; amounts roll up, quantities per element × item; received / issued after Stores |
| PD-006 | Money (18,2), qty (18,3). Additions: rate (18,4), UOM factor (18,6), tax % (5,2), round each line half-up then sum, arithmetic server-side | APPROVED; additions PROPOSED |
| PD-007 | (retired — see PD-017) | RETIRED |
| PD-008 | Approval ladder (owner correction 04-11-2026, cumulative, strictly sequential): ≤2L PM · >2L–10L PM→VP · >10L–25L PM→VP→ED · >25L–50L PM→VP→ED→FD · >50L PM→VP→ED→FD→MD. Configurable | APPROVED; design PD-054; CQ-22,23,24, CQ-127–131 open |
| PD-009 | QC: PM accepts → stock; rejects → rejected-material return | APPROVED; CQ-45,78 open |
| PD-010 | Indent is the only requisition document in Phase A | APPROVED; OQ-08 → proposed answer in OQ-89 (indent lines tagged with WBS element), awaiting CQ-117 |
| PD-011 | Multi-company/SPV/JV: companyId on business tables, user access per company/project, enforced in API | APPROVED |
| PD-012 | 3-tier: Next.js web → NestJS API → PostgreSQL | APPROVED |
| PD-013 | Structural master fields only until client samples arrive | APPROVED in principle; G-04 fields = PD-031 |
| PD-014 | en-IN, INR, IST, DD-MM-YYYY (date-time HH:mm), FY Apr–Mar | APPROVED |
| PD-015 | No hard-coded UI text/colours; Zod in packages/contracts; pages fetch, components props-only | APPROVED |
| PD-016 | Dev: Netlify (web), Hostinger (api), Neon (DB). Prod: one VM, private repo | APPROVED |
| PD-017 | No demo decision inherited | APPROVED |
| PD-018 | No Redis/worker in dev: sessions + lockout in PostgreSQL, in-memory rate limit | APPROVED (built G-03) |
| PD-019 | Local: Windows 10 + VS Code + Node, no Docker; DB = Neon | APPROVED |
| PD-020 | File storage and email deferred (Cloudflare R2; Resend/Hostinger mail) | APPROVED |
| PD-021 | Browser calls same-origin /api/*; Next.js rewrites to API_BASE_URL; no CORS | APPROVED (cookie verified G-03) |
| PD-022 | Hostinger api: type "Other", root "/", build `build:api`, entry `apps/api/dist/main.js`; Node 22 | DEFERRED — last in build order (PD-045) |
| PD-023 | Menu: Home · Purchase · Stores · Planning · Masters · HR · Administration. Approvals via bell + Home list. HR group added 18-11-2026 (G-14) | APPROVED |
| PD-024 | Theme defaults in apps/web/config/theme.ts (Demo-uie look), all configurable | APPROVED |
| PD-025 | Every menu item, screen and action gated by permission code | APPROVED |
| PD-026 | G-02c Genspark choices; shell sizes moved to theme.layout | APPROVED |
| PD-027 | G-02d Genspark choices (16) | APPROVED |
| PD-028 | Password login, argon2id, PostgreSQL sessions (httpOnly cookie), lockout 5 fails/15 min, permissions from DB | APPROVED |
| PD-029 | Username required, email optional+unique, password ≥8 letter+digit, 12 h session, forced first change, 10 logins/min/IP, last-admin protection | APPROVED |
| PD-030 | G-03 Genspark choices (27) incl. Prisma 7 config, case-insensitive unique indexes | APPROVED |
| PD-031 | G-04 masters + statutory fields (all optional, validated when entered): Company (PAN, TAN, CIN, LLPIN, entity type Company/SPV/JV, address, state, PIN); GST registrations per state (GSTIN check digit, state + PAN match); State master (GST codes, seeded, read-only); Project (billing GST registration); Site (address, contact); Store | APPROVED (built G-04a) |
| PD-032 | Item master + Excel import from client Material List | APPROVED — detailed in PD-040 |
| PD-033 | Scoped access: admin grants users one or more companies / projects / sites and roles; API refuses outside access; top-bar switcher | APPROVED — detailed in PD-037 |
| PD-034 | G-04a rules: codes immutable, no deactivate with active children, no create under inactive parent, no hard deletes (deactivate only), append-only audit, GST billing addresses, site contact | APPROVED (built G-04a) |
| PD-035 | G-04a Genspark choices (20) incl. audit FK ON DELETE RESTRICT, request id via AsyncLocalStorage, secrets dropped from audit snapshots, audit date filters whole days IST, CODE_IMMUTABLE / GSTIN_PAN_MISMATCH errors | APPROVED |
| PD-036 | Brand logo as Demo-uie: full logo 48 px above login card, app name below card; sidebar header full logo 32 px / mark 30 px when collapsed, links to Home; files in apps/web/public/brand; paths + sizes in theme.ts; initials fallback | APPROVED (built G-04a2) |
| PD-037 | Scoped roles (OQ-25 Option 1): each user_roles row = role + scope (GLOBAL / COMPANY / PROJECT / SITE); access derived from assignments down the hierarchy; menu = union of permissions; API checks permission against the record's scope; administration.* and ADMINISTRATOR only GLOBAL; out-of-scope record = 404; canManage per row; option endpoints for form pick lists; switcher context stored on session, auto-select when only one; existing links migrated to GLOBAL; findUsersWithRoleCovering helper for PD-008 | APPROVED (built G-04b, 9f9e1b1) |
| PD-038 | G-04b Genspark choices: removed assignments deleted from user_roles (user audit snapshot keeps before/after); site-scoped holders not returned by findUsersWithRoleCovering; site assignment makes its project selectable in switcher; create checks scope before parent existence (403, existence not revealed); visible-but-not-manageable = 403; roles with administration.* flagged requiresGlobalScope in role options | APPROVED |
| PD-039 | Genspark AI Code stopped after G-04b. Manual loop from G-05: Claude gives complete files + commands, owner pastes in VS Code, runs checks, branch dev/G-xx, Claude reviews SHA, ff-merge to main; migrations create-only then approved | APPROVED |
| PD-040 | Item master: Category (Group) IG-0001 · Item ITM-000001 · Units with decimals 0–3 · Use = Stock and issue / Stock only · HSN, GST % optional · no hard deletes · full audit · tabs Items / Categories / Units | APPROVED — built G-05a (54066c1) |
| PD-041 | Item master codes and approval flow: (1) codes = last saved code + 1 inside the save transaction under a per-series lock; no gaps, no reuse (IG-0001 categories, ITM-000001 items); batch-1 sequences dropped. (2) Rejected is its own status; maker edits and resubmits. (3) Approved items are locked; holder of masters.items.approve may "Reopen for edit" (remarks required) → Draft; reopened item blocked for new documents until re-approved; past documents unchanged (OQ-27). (4) Submit, approve, reject, reopen recorded in Audit Log as UPDATE with before/after status. (5) Self-approval allowed for items only (OQ-28). Case-insensitive unique: unit code, unit name, category name. | APPROVED |
| PD-042 | Item Excel import/export: upload → editable preview grid → import → results; no file stored (5 MB / 2,000 rows) · header detection (first 10 rows, Description + Unit + Group required) · unit/category matched by normalised spelling, unmatched = red with DB pick list + "apply to all rows with this spelling" · no auto-create of units/categories · duplicates (vs DB and within file) red, imported only if edited, else skipped · similar-item check = yellow warning (OQ-30 C: same category + same size + same numbers, similarity ≥ 0.85), imported as written unless corrected · "Check again" re-validates on API · Ready + yellow rows created in one transaction as Pending approval · bulk approve (max 200) · export in import layout · exceljs (MIT) · no migration | APPROVED — batch 1 G-05b |
| PD-043 | Shared item catalogue access: items view at any scope; items manage/approve GLOBAL only | APPROVED — 4cd0a8a, CI #55 |
| PD-044 | Vendor master (G-06): VEN-0001 no gaps; legal/trade name, type, PAN, Udyam+MSME category, address, payment terms, credit limit; GST rows, bank accounts, contacts; Draft→Pending→Approved; view any scope, manage/approve GLOBAL only, Comparison PO edit could not add back lines removed in an earlier save; edit matched vendor GST/contact by GSTIN/name | CLOSED — c4e61d0, CI #97 — built G-06: batch 1 f1f3e4e (CI #57); 2a a9257b8 (CI #58); 2b 059a4f4 (CI #59); 3a 0c419fd (CI #60); 3b 946b5a3 (CI #61); merged to main |
| PD-045 | Build order (owner, 20-10-2026): finish G-06 Vendors → Purchase → approval matrix/ladder (PD-008) → Stores → customer samples → HR Employee Master → Hostinger deploy test (PD-022). Revision (owner, 04-11-2026, OQ-87): PDEF-044 → G-12 approval ladder → G-13 WBS Master + G-14 Employee Master (after client answers) → PO print → Stores → deploy test | APPROVED; revision PROPOSED (OQ-87) |
| PD-046 | Indent (G-07): header project → site (Location) → store (optional), indent date, required-by date, requested by (text), remarks; lines = approved active items only, required qty, approved qty, purpose, remarks, one line per item; Draft → Pending → Approved / Rejected (edit + resubmit) / Cancelled (from Draft or Rejected); no self-approval; reject/cancel need remarks; number IND/<project>/<FY>/0001 given on Submit, no gaps, per project per FY (document_series table, reused by later documents); project picker lists only the user's assigned projects (auto-picked if one); permissions purchase.indents.manage / .approve checked on the project/site, not GLOBAL-only | APPROVED — built G-07: batch 1 a99f7d6 (CI #64); 2 0ba27be (CI #65); 3a a22fbb1 (CI #66); 3b 32f900a (CI #67); 3c 51113a1 (CI #68); merged to main |
| PD-047 | Purchase Enquiry (G-08): one project + one site (delivery location); lines from Approved indent lines of that site (approved qty > 0), several indents per enquiry; one indent line once per enquiry but may be in several enquiries; qty ≤ approved qty; 1–20 approved active vendors; enquiry date, quote due date (required, ≥ enquiry date), terms, remarks; Draft → Sent → Closed, Cancel from Draft/Sent (remarks); number ENQ/<project>/<FY>/0001 on Send, no gaps (document_series); no approval (ladder at PO); one print copy per vendor (OQ-52 A), PDF via browser; no email (PD-020); permission purchase.enquiries.manage on project/site | | APPROVED — built G-08: batch 1 4898639 (CI #70); 2 a248a1c (CI #71); 3a cd18ae4; 3b c415ddb (CI #73); PDEF-039 fix 335b9c0 (CI #74); merged to main |
| PD-048 | New status colour key `sent` (theme.ts, globals.css, status-chip.tsx, terminology) for Sent enquiries | APPROVED — cd18ae4 |
| PD-049 | Vendor Quotation (G-09): keyed in against a Sent enquiry, only for vendors on it; project/site copied from enquiry; one row per enquiry line (qty from enquiry, read-only), quoted line needs rate (18,4) + GST % (default from item), discount % optional, make/brand; charges Freight / Loading-Unloading / Other with own GST %; header vendor ref, quote date, valid until, delivery days, payment days; totals computed server-side (line round half-up then sum, PD-006); Draft → Submitted → Superseded / Cancelled; number QTN/<project>/<FY>/0001 on first Submit, no gaps; revisions R1, R2 keep number (OQ-54); one Submitted + one Draft per enquiry + vendor (DB-enforced); permission purchase.quotations.manage (not GLOBAL-only) | APPROVED — built G-09: batch 1 facdeb2 (CI #79); 2 e4039db (CI #80); 3a 12362d7 (CI #81); 3b 13bd729 (CI #82); merged to main 13bd729 |
| PD-050 | Comparison (CS): saved document CMP/<project>/<FY>/0001 given on Finalise; one open per enquiry; Draft stores per-line vendor + reason, grid live from latest Submitted quotations; Finalise records compared quotations, quotation line, net rate, rank and closes the enquiry; rank by net rate (rate less discount, GST excluded), ties share rank; non-L1 needs reason; only Draft cancellable; no approval (approval at PO, PD-008) | APPROVED — built G-10: batch 1 af15433 (CI #84); 2 0d5b3f5 (CI #85); 3a a65b7b9 (CI #86); 3b + PDEF-041 6b62344 (CI #87); merged to main |
| PD-051 | Comparison draft save checks only that each chosen vendor quoted the line; non-L1 reason and "at least one line" are checked at Finalise (ranks may change while vendors revise). Finalise closes the enquiry with its own audit row. A quotation recorded in a Finalised comparison cannot be cancelled | APPROVED — G-10 batch 2 |
| PD-052 | Comparison screens (G-10 batch 3a): list, new (enquiry picker → grid), detail, edit; one grid component for form and detail (vendors as columns by code, net rate + L1/L2 badge, expired warning, None column, reason column with "not L1" hint, footer = whole-quotation totals, delivery, payment terms, valid until); comparison screens use their own API error messages before the shared ones (same codes mean quotation errors); new status chip "Finalised" (theme.ts, globals.css, status-chip.tsx, terminology) | APPROVED |
| PD-053 | Purchase Order (G-11): source COMPARISON (from a Finalised comparison, one live PO per comparison + vendor, lines carry comparison line, rate/discount/GST % editable with "Quoted" hint) or DIRECT (any approved active items and vendors, no indent link); qty may differ from enquiry qty (hint, ladder controls); header company/project/site/store, billing = project billing GST registration, vendor GST row (none = unregistered), vendor contact, subject, vendor quotation ref + date, delivery date, payment days, remarks, terms rows (defaults from client sample); GST split CGST+SGST same state / IGST different / none unregistered, per line half-up (PD-006); Draft → Submitted → Cancelled (remarks), approval in G-12; number PO/<project>/<FY>/0001 on Submit, no gaps; revision after approval in G-12; permissions purchase.purchaseOrders.view/.manage on project/site; print per client sample | APPROVED — G-11 batch 1 3e1dba8 (CI #89); 2a d776c06 (CI #90); 2b 1f37edd (CI #91); 2c d9e54fd (CI #92); 3a 4a18d20 (CI #93); 3b b1b4f93 (CI #94); 3c-A c2a96e4 (CI #96), merged to main; PDEF-044 fixed; print pending |
| PD-054 | Approval workflows (G-12): Administration → Approval Workflows (administration.approvalWorkflows.manage, GLOBAL); per document type (PO first); ordered levels = role + "applies when value above" (L1 PM ₹0, L2 VP ₹2,00,000, L3 ED ₹10,00,000, L4 FD ₹25,00,000, L5 MD ₹50,00,000); cumulative strictly sequential (PD-008 corrected); level 1 always applies, amounts non-decreasing, each role once; versioned, in-flight POs keep their route. Route levels fixed at Submit; approver per level resolved when the PO reaches it (PD-037 findUsersWithRoleCovering): one holder = shown read-only, several = the submitter/previous approver picks one; maker picks only the next level. Route panel shows done/current/later levels with names or warnings. OQ-98 b: maker holding level-1 role = level 1 approved at Submit (≤₹2L → Approved). OQ-94 c / OQ-100 b: same person on several levels (adjacent or not) approves once, other levels "same approver". Maker never approves above level 1 (OQ-95). Reject → remarks → back to maker, route restarts. No active holder / chosen approver deactivated or role removed → level On hold, in-app notification to maker + admins; one new holder = auto-assigned, several = admin picks; admin "Route to higher level" (ED/FD/MD, reason required). Revisions start a new route (OQ-74). In-app only (PD-020, PD-023); full audit | APPROVED — DONE 16-11-2026: matrix screens, route on Submit, approve/reject, on hold, admin reassign/route-higher, notifications (bell) and Home "Waiting for my approval"; merged to main after browser test. Delegation ON HOLD (OQ-97) |
| PD-055 | G-12 data model: approval_workflows (versioned, one current per document type + company, null company = all, NULLS NOT DISTINCT), approval_workflow_levels (role, "above" amount, maker tick level 1 only), approval_steps (route per PO per submit cycle; Waiting/Pending/On hold/Approved/Rejected/Closed; decision Approved/Same approver/Maker submit/Rejected; admin route-to-higher role + reason; one open step per PO), approval_delegations, notifications (in-app; text from terminology); PO statuses + Approved/Rejected/Superseded (Submitted = pending approval), approvalWorkflowId, approvalCycle, approvedAt, supersededAt; permission administration.approvalMatrix.manage (existing Approval matrix screen, replaces "approvalWorkflows" in PD-054); two migrations (enum values, then CHECKs) | APPROVED — batch 1 afbc609 (CI #98); 2a f2be738 (CI #99, migration po_status_checks); 2b f196609 (CI #100, migration approval_amount_basis, route/approve/reject) ; PDEF-045/046 fix f382bba (CI #101) ; delegation (2c-2) ON HOLD 10-11-2026 — approval_delegations table kept unused, no API/screens |
| PD-056 | Employee Master (G-14), HR menu: Employees + Designations. Employee No. EMP-000001 (system, no gaps, immutable) + Employee Code (client, mandatory, unique across companies ignoring case/spaces, editable with remarks + audit; linked username renamed in same save). Mandatory now: Company (list; auto if one, else first by code, fixed after create), Employee Code, Full name. Optional: designation, work location (HO / Project + optional Site), DOJ, DOL, official email (unique, must match company email domain when set), mobile. Status Left from leaving date; sign-in refused once DOL ≤ today IST. Deactivate only for mistakes; no hard deletes; full audit. Create user from employee (username = code, temp password, forced change). Excel import with optional user creation (one common temp password). Designations DSG-0001, shared, manage GLOBAL only. Child tables (personal, address, statutory, bank, professional, pay) later; employee approval later | APPROVED — batch 1 6526004 (CI #111); 2a d566ad2 (CI #112) ; 2b c6bd35f (CI #114); 2c fba3b57 (CI #115); 3a b71fe9e (CI #116); 3b 03d7dac (CI #117); 4a-1 f0aeba3 (CI #118)…18686bf (CI #119); 4b-1 7227921 (CI #120); 4b-2 1d9b68f (CI #121) — Users screen lock for linked users; 4c-1 import contract 9a3f9cb (CI #123); 4c-2a 0600435 (CI #125); 4c-2b e3f62f9 (CI #126) — Employee import API complete; 4d 7919539 (CI #127) — Employee import screen, browser tested by owner |
| PD-057 | G-15 WBS & material BoQ — design docs/G-15-WBS-BOQ.md (OQ-166..OQ-173) | APPROVED — prompt 1 e949e3e (schema, contracts, API); prompt 2 WBS screens + Excel import (53d0646); prompt 3 material BoQ backend + approval ladder (1854bbf); prompt 4 BoQ screens, BoQ Excel import, BoQ choice on the Approval matrix screen (no schema change) (0503c80); prompt 5 WBS element on indent and PO lines, budget warnings, in-use check (migration 20261228120000_g15_wbs_links) — built: p1 e949e3e, p2 53d0646, p3 1854bbf, p4 0503c80, p5 927afbb, p6 92fdcb2; awaiting owner browser test and merge|


## Owner questions

| ID | Question | Status |
| --- | --- | --- |
| OQ-01,02,09,13–17 | (see history) | CLOSED |
| OQ-03 | Adopt terminology/theme/Zod rules | CLOSED → PD-015 |
| OQ-04 | Excel library? | CLOSED — exceljs (MIT), PD-042 |
| OQ-05 | Purchase/Stores reports in Phase A | DEFERRED |
| OQ-06 | Opening stock import | WITH CLIENT |
| OQ-07 | Rate precision | OPEN → PD-006 additions |
| OQ-08 | Meaning of "WBS will send the Indent" | OPEN |
| OQ-10 | UIE-only or resold (tenant layer)? | OPEN |
| OQ-11 | Login identifier | CLOSED — username/emp code or email |
| OQ-12 | Locale defaults | CLOSED → PD-014 |
| OQ-18 | Laptop Node/pnpm | CLOSED — Node 22.23.3, pnpm 12.9.1 |
| OQ-19 | Genspark runs commands? | CLOSED — yes, on laptop |
| OQ-20 | Generic error text, seconds in date-time | CLOSED — keep text; no seconds |
| OQ-21 | G-03 single run | CLOSED — ran in parts |
| OQ-22 | Can users have no email? | OPEN (assumed yes) |
| OQ-23 | `trust proxy` value per deployment | OPEN — at deploy |
| OQ-24 | User access model (company-wide vs per project) | CLOSED → PD-033 |
| OQ-25 | Roles per scope (Option 1) or global (Option 2)? | CLOSED — Option 1 → PD-037 |
| OQ-26 | Tagline under the logo? Text? | OPEN — default none |
| OQ-27 | Edited approved item while pending: usable or blocked? | CLOSED — blocked for new documents until re-approved; past documents unchanged |
| OQ-28 | Self-approval of items? | CLOSED — item master only: holder of masters.items.approve (VP) may approve own item; all other documents keep maker-checker; audit records both actions |
| OQ-29 | Can a Pending item be edited? | CLOSED — no; only Draft and Rejected are editable; Approved needs Reopen (PD-041) |
| OQ-30 | How to detect spelling mistakes in the import | CLOSED — C: similar-item check (description + size vs existing items and other rows in the file; near-match ≥ 0.85 = yellow warning, exact = red duplicate); own code, no library, no migration (PD-042 item 11) |
| OQ-31 | Duplicate rows in the file: first row kept, later copies flagged even when the first row is red | CLOSED — owner: keep as is |
| OQ-32 | Item use for imported items | CLOSED — owner: Item use column in the import grid, default Stock and issue, apply-to-all; sent per row to /api/items/import |
| OQ-33 | Bulk approve selection: current page only, only pending items | CLOSED — ok (1ec42cb, CI #53) |
| OQ-34 | Roles with item manage/approve global-only in user form/API | CLOSED — 7a5ed5e, CI #56 |
| OQ-35 | Vendor details: (a) unregistered = no GST rows, GST rows reuse company types; (b) no self-approval (OQ-28 items-only); (c) PAN and Udyam unique among vendors; (d) approved vendor locked incl. GST + bank (reopen to change), contacts always editable, bank number masked for non-managers | CLOSED — owner ok (f1f3e4e) |
| OQ-36 | Vendor maker-checker: the submitter can neither approve nor reject their own vendor (SELF_APPROVAL_NOT_ALLOWED); no "withdraw" — maker asks another approver to reject | CLOSED — owner ok (a9257b8) |
| OQ-37 | Audit Log stores vendor bank account numbers masked (XXXXXX1234); full number only on the vendor screen for masters.vendors.manage holders | CLOSED — owner ok (059a4f4) |
| OQ-38 | Indent lines: item master only (approved, active items) | CLOSED — item master only |
| OQ-39 | Indent approver until the matrix: holder of purchase.indents.approve on that project/site (or company/global), never the creator | CLOSED — ok |
| OQ-40 | Approved qty: approver may lower per line (0 = refused), never above required | CLOSED — ok |
| OQ-41 | Indent number IND/<project code>/<FY>/0001, per project per FY, given on Submit | CLOSED — ok |
| OQ-42 | Requested by = text field (HR master later); posted by = logged-in user | CLOSED — ok |
| OQ-43 | Indent: (a) indent date not in the future (IST); (b) while Draft/Rejected, saving replaces the line rows (full before/after lines in Audit Log) | CLOSED — owner ok (0ba27be) |
| OQ-44 | Indent date (editable, no future date) and Requested by (free text) kept as built; options for the customer: date read-only set on Submit / set on first save / limited back-dating; Requested by pre-filled with the logged-in user / always the logged-in user / free text | WITH CLIENT |
| OQ-45 | Can one enquiry combine lines from several approved indents of the same project? | CLOSED — yes |
| OQ-46 | Can one indent line go into more than one enquiry? | CLOSED — yes; indent shows the enquiries per line; quantity used up only by PO |
| OQ-47 | Enquiry qty vs approved indent qty | CLOSED — may be lower, never higher (default accepted) |
| OQ-48 | Does an enquiry need approval? | CLOSED — no; approval ladder at PO (default accepted) |
| OQ-49 | Printable enquiry in G-08? | CLOSED — print view now, PDF later (default accepted) |
| OQ-50 | Enquiry header fields | CLOSED — quote due date (required), delivery = site address, free-text terms (default accepted) |
| OQ-51 | Lines in one enquiry from indents of one site only (site = delivery location) | CLOSED — ok (schema 4898639) |
| OQ-52 | Enquiry print: one copy per vendor or one common copy? | CLOSED — A: one copy per vendor (vendor in "To" block, others not shown); printable when Sent/Closed; vendor picker + browser Print / Save as PDF; indent numbers not printed; vendor GSTIN = registration in the site's state, else first active |
| OQ-53 | Company logo on the printed enquiry (and later PO)? | OPEN — default: company name + address as letterhead, no logo |
| OQ-54 | Vendor revises rates after submit? | ACCEPTED (default) — Revise creates R1, R2… with same number; latest Submitted used for comparison, older become Superseded; only while enquiry is Sent |
| OQ-55 | GST split CGST+SGST vs IGST on quotation? | ACCEPTED (default) — store GST % only; split decided at PO from vendor state vs delivery/billing state |
| OQ-56 | Freight / loading / other charges? | ACCEPTED (default) — header charges Freight, Loading-Unloading, Other (with description), each with amount + GST %, included in grand total |
| OQ-57 | Excel import of quotations? | ACCEPTED (default) — key-in only in G-09; import later, same pattern as item import |
| OQ-58 | Quotation rules: (a) quote date not in the future (IST) and not before the enquiry date; (b) create / edit / submit / revise only while the enquiry is Sent, existing quotations untouched after Close/Cancel, Cancel still allowed; (c) a line cannot be quoted if its item is no longer approved and active (OQ-27); (d) number FY from the quote date; (e) saving a Draft replaces its line and charge rows, full before/after in Audit Log | CLOSED — defaults accepted (built in batch 2, e4039db) |
| OQ-59 | Superseded quotation chip label: "Revised" (existing theme key) or its own "Superseded" chip? | CLOSED — owner: "Revised" |
| OQ-60 | Comparison is a saved document with number CMP/<project>/<FY>/0001 | APPROVED → PD-050 |
| OQ-61 | Vendor chosen per line (order may split across vendors) | APPROVED → PD-050 |
| OQ-62 | Rank by net rate after discount, GST excluded; charges and grand total shown per vendor | APPROVED → PD-050 |
| OQ-63 | Choosing a vendor that is not L1 requires a reason | APPROVED → PD-050 |
| OQ-64 | Only latest Submitted quotation per vendor compared; expired valid-until = warning, not excluded | APPROVED → PD-050 |
| OQ-65 | Finalise closes the enquiry; comparison has no approval (approval at PO, PD-008) | APPROVED → PD-050 |
| OQ-66 | Can a Finalised comparison be cancelled? | CLOSED — ok: no; cancel that PO and raise a direct PO to another vendor |
| OQ-67 | New comparison: the "Expired" flags are worked out for today's date when the grid opens; changing the comparison date in the form does not refresh them on screen. The API re-checks with the saved date on Save/Finalise. Recommend: accept for now | CLOSED |
| OQ-68 | PO source | CLOSED — owner: from a Finalised comparison (one PO per selected vendor) and also direct PO without enquiry (free entry) |
| OQ-69 | PO qty vs enquiry qty | CLOSED — owner: may be lower or higher (approval ladder controls); hint under qty when it differs from the enquiry qty |
| OQ-70 | PO header (company/project/site/store from enquiry; billing = project billing GST registration; vendor GST row; payment terms from vendor, editable; delivery date, address, terms, remarks) | CLOSED — ok |
| OQ-71 | GST split: same state CGST+SGST, different IGST, unregistered none; server-side half-up per line | CLOSED — ok |
| OQ-72 | PO statuses in G-11: Draft → Submitted → Cancelled (remarks); approval in G-12 | CLOSED — ok |
| OQ-73 | PO number PO/<project>/<FY>/0001 on Submit, no gaps | CLOSED — ok (sample format UIEPL/xxxx/xxxx/26-27 pending CQ-82, see OQ-81) |
| OQ-74 | Change after approval = revision, same number, re-approval, old Superseded | CLOSED — ok |
| OQ-75 | Permissions purchase.orders.view/.manage on project/site; .approve in G-12 | CLOSED — ok |
| OQ-76 | Direct PO contents | CLOSED — owner: any active approved items and approved vendors; a PO is either Direct or From comparison (see OQ-82) |
| OQ-77 | PO from comparison: rate/discount/GST % editable with "Quoted" hint; one comparison line on one live PO | CLOSED — ok |
| OQ-78 | PO print: rate after discount; one tax row per GST rate; charges only if present; amount in words (lakh/crore); final print after approval, earlier preview watermarked | CLOSED — ok |
| OQ-79 | PO terms: editable rows pre-filled from sample's six clauses; defaults in one config; admin edit later | CLOSED — ok |
| OQ-80 | PO header extra fields: subject, vendor quotation ref + date, vendor contact | CLOSED — ok |
| OQ-81 | PO number PO/<project>/<FY>/0001 until CQ-82 answered | CLOSED — ok |
| OQ-82 | Direct PO: no indent link, no mandatory reason; source fixed at creation | CLOSED — owner yes |
| OQ-83 | One live PO per comparison + vendor (DB partial unique index); lines removed from it are ordered via a direct PO | CLOSED — owner yes |
| OQ-84 | Comparison PO lines: (a) while Draft, lines can be removed and re-added — picker lists only comparison lines where this vendor was chosen and not on another live PO; (b) items not in the comparison go on a direct PO; (c) after Submit, change = cancel and re-raise (revision in G-12) | CLOSED — owner ok (built 2b/2c) |
| OQ-85 | PO API defaults: (a) PO date not future (IST), comparison PO not before comparison date; (b) GST-registered vendor must have a GST registration chosen; (c) inactive store / vendor GST / contact already saved on a draft may stay, not newly chosen; (d) Submit re-checks against current masters and stops if billing GST, tax type or total would change | CLOSED — owner ok (built 2b/2c) |
| OQ-86 | Editing a comparison PO: (a) lines removed in an earlier save cannot be added back; (b) edit matches vendor GST/contact by GSTIN and name | CLOSED — (a) removed lines can be added back; (b) ids added to PO response (PDEF-044). |
| OQ-87 | Build order: PDEF-044 → G-12 approval ladder → G-13 WBS + G-14 Employee (after client answers) → PO print → Stores → deploy test | OPEN — owner direction 04-11-2026 (ladder next); confirm |
| OQ-88 | Public dev repo holds client data (PO format with GSTIN, material list, preview.json in history); employee master is personal data (DPDP Act 2023). Options: make dev repo private, or keep client files out of Git (client-inputs/ ignored) | OPEN — recommend: employee file never committed; decide on repo privacy |
| OQ-89 | WBS defaults: WBS per project, imported from Excel in client layout; code unique per project, parent must exist, child code need not start with parent code; level from parent, no fixed limit; leading "- " stripped; Account Head / Cost Type / Classification stored as text (no finance module); indent lines tagged with a lowest-level WBS element (answers OQ-08); deactivate only; template library later | OPEN — waits for CQ-115–121 |
| OQ-90 | Employee master defaults: Emp Code as given by client (unique, immutable), name, designation (Designation master), work location (Head Office / project site), DOJ, email (domain rule OQ-91), phone, status Active/Left + leaving date, optional link to login user; Excel import; no statutory HR fields in Phase A; approvals role-based (PD-037/PD-054), designation display only; indent "Requested by" becomes employee picker (OQ-44) | OPEN — waits for CQ-122–126 |
| OQ-91 | Employee email domain: "Official email domain" on Company master (UIEPL = uniqueinfraengineers.in; SPV/JV own), employee email must end with @<company domain>, case-insensitive, API-enforced; also applies to login users linked to an employee, not to unlinked users | CLOSED — owner ok |
| OQ-92 | Approval level approver = role resolved on PO's project/company/global | CLOSED — owner: roles only, no named users; submitter picks when several holders (PD-054) |
| OQ-93 | Meaning of "VP+ED" | CLOSED — owner: cumulative strictly sequential ladder PM→VP→ED→FD→MD (PD-008 corrected) |
| OQ-94 | Same person holding two roles in one route (e.g. VP and ED): (a) not allowed — each level a different person, Submit refused if impossible (recommended); (b) allowed, approves twice; (c) allowed, one approval counts for both | CLOSED — (c) allowed, one approval counts for both levels |
| OQ-95 | Rejection returns PO to maker (edit → resubmit, route restarts at level 1); maker never approves own PO; maker being only holder of a level's role blocks Submit | CLOSED — owner ok (exception question OQ-98) |
| OQ-96 | Workflow edits create a new version (applies on save, no effective date — OQ-107); pending POs keep their route | CLOSED — owner ok |
| OQ-97 | Delegation: approver sets delegate + date range, delegate must hold the level's role, "on behalf of" recorded; admin may reassign a pending level | CLOSED (rule) — delegation build ON HOLD by owner 10-11-2026; admin reassign built 872300e (OQ-119) |
| OQ-98 | Maker is the Purchase Manager: (a) strict — another PM must approve level 1; (b) maker's own Submit counts as level-1 (PM) approval, recorded "submitted by PM"; higher levels still need others | CLOSED — (b) maker's Submit = level-1 approval; ≤₹2L approved at once, >₹2L goes to VP onward |
| OQ-99 | Chosen approver deactivated / loses role while pending | CLOSED — level On hold + notification to maker and admins until a holder exists (one = auto, several = admin picks); emergency: admin routes to a higher role (ED/FD/MD) with reason |
| OQ-100 | Same approver on non-adjacent levels | CLOSED — (b) one approval covers all levels held by that person |
| OQ-101 | Admin routes a level to a higher role that is also a later level in the route — one approval covers both? | CLOSED — yes |
| OQ-102 | Current approver also holds the next level's role — that level auto-completes even if other holders exist? | CLOSED — yes |
| OQ-103 | Approver access: authority comes from holding the level's role (no separate purchase.purchaseOrders.approve permission, OQ-92); the assigned/past approver can open that PO even without purchase.purchaseOrders.view on its site | CLOSED — yes (05-11-2026) |
| OQ-104 | POs already Submitted before G-12 have no route: stay Submitted with note "Submitted before approval workflows", can only be cancelled and re-raised | CLOSED (05-11-2026) — no workflow configured → Submit disabled with note + API refuses; Submitted test POs from before G-12 left as is (no route; new POs used for ladder testing) |
| OQ-105 | Workflow scope: one workflow for all companies, optional override per company (CQ-130); no workflow set up = Submit refused with "No approval workflow for purchase orders" | CLOSED — yes (05-11-2026) |
| OQ-106 | Administrator cannot approve any PO and cannot be an approval level; Administrator may only re-route a pending step (another holder of the role, or a higher role with reason) when the approver has left. A user holding ADMINISTRATOR + another role approves only as that other role | CLOSED — owner 05-11-2026 |
| OQ-107 | Workflow change takes effect immediately on save (no effective-date column); future-dated versions only if the client asks | CLOSED — (a) owner 05-11-2026 |
| OQ-108 | Rejected PO resubmitted after a workflow change uses the version current at resubmission | CLOSED — yes (05-11-2026) |
| OQ-109 | PO approval route compares which value? | CLOSED 06-11-2026 — Net amount = lines after discount, excl. GST and charges (PO `subtotal`). One setting per workflow version: amountBasis NET_AMOUNT (default) / GRAND_TOTAL; versions are immutable so the PO's version records the basis used |
| OQ-110 | Can a role holder without PO view permission approve? | CLOSED 06-11-2026 — Yes, per OQ-103: approver candidates = active holders of the level role on the PO's project (GLOBAL/COMPANY/PROJECT); being on the PO's route (assigned or past approver) grants view of that PO, no separate purchase.purchaseOrders.view needed. None → Submit/Approve refused (OQ-104) |
| OQ-111 | Rejected PO handling | CLOSED 06-11-2026 — Maker may edit (status stays REJECTED while editing, DB check needs number) or cancel with remarks; resubmit keeps the same number, starts a new cycle from level 1, uses the current workflow version and new value |
| OQ-112 | Cancel / change during and after approval | CLOSED 06-11-2026 — Submitted: cancellable with remarks until final approval; open steps Closed, current approver notified. Approved: no edit, no cancel in G-12; later change = revision (PD-045) and cancel of approved PO = request approved by highest approver, blocked after GRN (with Stores). Rejected: see OQ-111. Client may change later |
| OQ-113 | Same approver holds next level's role | CLOSED 06-11-2026 — Next level auto-recorded SAME_APPROVER (OQ-94 c), even if others hold that role |
| OQ-114 | Notification read API | CLOSED 06-11-2026 — 2b only writes notification rows; read / mark-read API with the bell in batch 3 |
| OQ-115 | No approval matrix saved | CLOSED 06-11-2026 — Submit refused: "No approval matrix is set up for purchase orders. Ask the administrator." |
| OQ-116 | Rejected PO edited before resubmit: can the PO date change? | CLOSED 06-11-2026 — No. PO date locked once the PO has a number; edit of a Rejected PO with a different date refused (INVALID_DATE). Number, FY and date stay as first submitted |
| OQ-117 | When does a level go On hold? | CLOSED — approved ("OQ-117 to OQ-121 ok"); built in 2c-1 (872300e): immediately on approver deactivation / role removal (same transaction), and when the route reaches a level with no qualifying holder (previous approval kept) |
| OQ-118 | Who are "admins" for On hold notifications and reassign/re-route? | CLOSED — approved ("OQ-117 to OQ-121 ok"); built in 2c-1: active users holding the Administrator role (OQ-106), no new permission |
| OQ-119 | Admin actions on a level | CLOSED — approved ("OQ-117 to OQ-121 ok"); built in 2c-1: reassign to another holder of the same role on Pending/On hold (reason, audit); route to higher role only on On hold — any role at a later level of the PO's workflow version (reason in routeReason); new approver must hold the role, not the maker |
| OQ-120 | Delegation rules | ON HOLD — owner 10-11-2026: delegation feature deferred; draft rules (self-service, no overlap, no chaining, IST whole days, delegate holds the role, not the maker) to be re-confirmed when resumed |
| OQ-121 | Same-approver coverage after a delegate acts | ON HOLD — with OQ-120; when resumed: count decidedById, not approverId |
| OQ-122 | Auto-assigned sole holder (re-check after user/role save) who already approved an earlier level of the cycle | OPEN — proposed: assigned anyway for now (approves again); revisit with batch 3 screens |
| OQ-123 | Approval Matrix shows current versions only; older versions not listed | CLOSED 10-11-2026 — owner ok; each save visible in Audit Log; history screen later if asked |
| OQ-124 | Company override on the screen while CQ-130 is open | CLOSED 10-11-2026 — owner ok: built now (API already supports it) |
| OQ-125 | Bell / Home approvals need a small notifications API | CLOSED 10-11-2026 — owner ok: built in 3c after 3a/3b |
| OQ-126 | Approval Matrix save does not check the version the editor started from (a later save replaces an earlier one without warning; both are kept as versions + Audit Log) | OPEN — recommended: accept for now (one or two admins); add a "based on version" check later if needed |
| OQ-127 | Chip label for a Submitted PO | CLOSED 14-11-2026 — "Pending approval" (existing statuses.pendingApproval) |
| OQ-128 | Approver without purchase.purchaseOrders.view has no sidebar entry | CLOSED 14-11-2026 — accepted; reaches the PO via link until the bell / Home list (3c); detail page relies on API access (OQ-103) |
| OQ-129 | Bell count refresh | CLOSED 16-11-2026 — on page load only (incl. refresh after an action); no polling |
| OQ-130 | Notification list size and order | CLOSED 16-11-2026 — latest 30; action needed first, then unread, then read; newest first in each group; no cleanup job in Phase A |
| OQ-131 | Home when nothing is waiting | CLOSED 16-11-2026 — "Nothing waiting for you" |
| OQ-132 | PO print layout (from the client PO sample) | ON HOLD — owner 16-11-2026, after G-14 |
| OQ-133 | Is Employee Code required? | CLOSED 16-11-2026 — superseded by OQ-139 (mandatory now) |
| OQ-134 | How is a leaver recorded? | CLOSED 16-11-2026 — (a) Date of leaving; shows Left once passed, linked user cannot sign in; Deactivate only for records created by mistake |
| OQ-135 | Username when Employee Code changes | CLOSED 16-11-2026 — (a) Linked username changes in the same save, with audit row |
| OQ-136 | Employee Code uniqueness | CLOSED 16-11-2026 — (a) Across all companies, ignoring case and spaces |
| OQ-137 | Password for users created by import | CLOSED 16-11-2026 — (a) One common temporary password typed at import, meets password policy, forced change |
| OQ-138 | Work location | CLOSED 16-11-2026 — (a) Optional; when entered Head Office or Project, Site optional |
| OQ-139 | Mandatory employee fields | CLOSED 16-11-2026 — Employee No. (system), Employee Code (unique), Full name; more after client response |
| OQ-140 | Company on employee | CLOSED 16-11-2026 — Required list; auto when one company, else first in list, user may change before save; fixed after create; list = companies where user has hr.employees.manage |
| OQ-141 | Leaver sign-in block without a worker | CLOSED 16-11-2026 — Sign-in and session checks refuse users whose employee DOL ≤ today (IST); saving DOL ≤ today also deactivates the user with audit; Users screen shows Left  Built: user deactivated + sessions ended on save f0aeba3 (4a-1); sign-in and every session check refuse a refuse a Left employee's user 18686bf (4a-2) |
| OQ-142 | "First company in the list" | CLOSED 16-11-2026 — Sorted by company code A–Z |
| OQ-143 | G-14 data defaults | CLOSED 18-11-2026 — (a) Designations shared, DSG-0001 no gaps, name unique ignoring case; (b) official email unique when entered; (c) code: spaces removed, uppercase, A–Z 0–9 / . _ -, max 40; (d) full name max 120. Built 6526004 |
| OQ-144 | Designation rules | CLOSED 18-11-2026 — (a) hr.designations.manage GLOBAL only, view at any scope; (b) no deactivate while active employees use it. Built d566ad2 |
| OQ-145 | Scope of HR employee permissions | CLOSED 18-11-2026 — (a) hr.employees.view / .manage count only from a COMPANY or GLOBAL assignment covering the employee's company; project/site-only holders see no employees. Built G-14 batch 2b |
| OQ-146 | Company email domain changed later | CLOSED 18-11-2026 — owner ok: new domain applies to new saves only; existing employee emails are not re-checked until that employee is next edited. Built fba3b57 |
| OQ-147 | Duplicate Employee Code check while typing (design: "on blur and on save") | CLOSED 19-11-2026 — owner ok: check on save only (API refuses DUPLICATE_EMPLOYEE_CODE, form shows it); a while-typing check across all companies comes with batch 4 import, which needs the same lookup. Built 03d7dac |
| OQ-148 | Who may create a sign-in user from an employee | CLOSED 19-11-2026 — (a): whoever holds hr.employees.manage on the employee's company; no separate permission and no extra Roles & Permissions option (owner, 19-11-2026). User created with no roles; Administrator assigns roles. Only an active employee who has not Left, without a linked user; API f0aeba3 (4a-1); screens 7227921 (4b-1) |
| OQ-149 | Linking an existing user to an employee | CLOSED 19-11-2026 — (b) with the same permission: candidates = active users not linked to any employee and not holding ADMINISTRATOR at any scope (admin users can never be linked). On link: username = Employee Code, display name = Full name, email = official email when entered (else the user's email kept); user's roles kept; audit rows on User and Employee; API f0aeba3 (4a-1); screens 7227921 (4b-1) |
| OQ-150 | Users screen for a linked user | CLOSED 19-11-2026 — (a): username, display name and email read-only there ("Change on the employee record"); API refuses changes for a linked user (LINKED_TO_EMPLOYEE); roles and active flag stay editable; Users list/detail show the employee code and Left (4b-2) |
| OQ-151 | Employee import: file columns | CLOSED 24-11-2026 — owner ok, replaced by the client headings: S. No (ignored), EMP CODE → code*, Name of the Employee → fullName*, Designation, DOJ → dateOfJoining, Email IDs → officialEmail; Company from OQ-154; no Work location / Project / Site / DOL / Mobile columns |
| OQ-152 | Employee import: rows whose Employee Code already exists | CLOSED 24-11-2026 — owner ok red, skipped (DUPLICATE_EXISTING); import only creates new employees, edits are done on screen. Same code twice in the file: red (DUPLICATE_IN_FILE) |
| OQ-153 | Employee import: unmatched names and dates | CLOSED 24-11-2026 — owner ok for Designation (yellow), dates and email domain; Company / Project / Site matching not used (OQ-154); unmatched Designation = yellow, imported without designation (no auto-create); dates accepted as Excel dates or DD-MM-YYYY / DD/MM/YYYY (widened by OQ-157, OQ-162); wrong email domain = red (OQ-91) |
| OQ-154 | Employee import: the file has no Company column | CLOSED 24-11-2026 — (a) the import screen has a Company dropdown (auto-selected when there is only one company, OQ-140); all rows in the file go to that company. Work location is left blank (OQ-138) |
| OQ-155 | Import: same EMP CODE twice in the file | CLOSED 24-11-2026 — first kept, later copies red; compared ignoring case and spaces (OQ-136) |
| OQ-156 | Import: Designation matching | CLOSED 24-11-2026 — normalised name vs active designations; none/inactive = yellow, imported without designation; no auto-create |
| OQ-157 | Import: DOJ formats | CLOSED 24-11-2026 — Excel date or DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY; unreadable = red; future = yellow |
| OQ-158 | Import: email when company has no official domain | CLOSED 24-11-2026 — (b) red; email unique vs employees and users |
| OQ-159 | Import: Create users | CLOSED 24-11-2026 — username = code; existing username/email red only when ticked; temp password per PD-029, forced change; no roles (OQ-148) |
| OQ-160 | Import: limits and commit | CLOSED 24-11-2026 — 5 MB / 2,000 rows; header in first 10 rows (EMP CODE + Name of the Employee required); Ready + yellow rows in one transaction, EMP-000001 no gaps, audit per row; red skipped; no file stored (PD-042) |
| OQ-161 | Import: scope | CLOSED 24-11-2026 — hr.employees.manage on the chosen company (COMPANY/GLOBAL, OQ-145); dropdown lists only those companies |
| OQ-162 | Import: DOJ formats, wider (extends OQ-157) | CLOSED 03-12-2026 — owner option B: Excel date cells; day-first text DD-MM-YYYY / DD/MM/YYYY / DD.MM.YYYY; also month names such as 15-Mar-2022 (four-digit year); two-digit years are not guessed, see OQ-164; anything else red (DATE_OF_JOINING_INVALID); future = yellow; month-first is never guessed |
| OQ-163 | Import: placeholder or several addresses in Email IDs | CLOSED 03-12-2026 — owner option A: NA, N/A, "-", "--" (case ignored) = blank, so no email and no email checks; a cell with several addresses = red EMAIL_INVALID, fixed in the grid |
| OQ-164 | Import: two-digit year and month-name details | CLOSED 03-12-2026 — owner: a two-digit year (could be 19yy or 20yy) is red (DATE_OF_JOINING_INVALID), never guessed, the user corrects it in the grid; month names (from the recommendation): English, first three letters up to the full name, case ignored ("Sept" accepted), day always first, year always four digits |
| OQ-165 | Import: implausible DOJ years | CLOSED 03-12-2026 — owner: refuse only year 0000 (the database cannot store it) for now; no other year limits; revisit if real files show typos such as 0022 or 2202 |
| OQ-166 | W-1: what is the BoQ? | CLOSED 28-12-2026 — (a) MATERIAL budget: Item Master items with qty + rate on WBS leaf nodes; client contract BoQ / rate analysis / RA billing = later phase |
| OQ-167 | W-2: where does a project WBS come from? | CLOSED 28-12-2026 — (a) WBS Template library shared by all companies (WBT-0001, gapless); copied to a project only while it has no WBS nodes; project edits never change the template |
| OQ-168 | W-3: WBS depth, leaf and deactivation rules | CLOSED 28-12-2026 — (a) max 4 levels, level derived from parent; BoQ lines only on leaf nodes (active, no active children); no child under a node with BoQ lines; no deletes; deactivate refused while active children exist (later also while BoQ / open indent / PO lines use it); reactivate refused while parent inactive |
| OQ-169 | W-4: does the budget block documents? | CLOSED 28-12-2026 — (b) WARNING only, never blocks |
| OQ-170 | W-5: BoQ approval and revisions | CLOSED 28-12-2026 — existing approval ladder by BoQ value (one level = single approval); latest APPROVED counts; a new revision replaces it only when approved; old becomes SUPERSEDED |
| OQ-171 | W-6: when is a WBS element required on documents? | CLOSED 28-12-2026 — once the project has an APPROVED BoQ, every new/edited indent line and direct-PO line needs a WBS leaf; enquiry / comparison / comparison-PO lines inherit from the indent line; existing documents untouched |
| OQ-172 | W-7: errors in the client WBS file | CLOSED 28-12-2026 — RED in import (e.g. parent "UIEPL-INFRA" that does not exist); fixable in the file or in the import grid, then "Check again" |
| OQ-173 | W-8: Account Head, Cost Type, Statutory Classification | CLOSED 28-12-2026 — optional free text, max 200 |
| OQ-174 | Hosting of the demo (web and API) | CLOSED 28-12-2026 — web + API as two Hostinger Node.js apps deployed from main (api type Other, entry apps/api/dist/main.js; web type Next.js); DB Neon |
| OQ-175 | WBS Progress / budget: which indents count as "indented" | OPEN — proposed: submitted and approved only (today every indent not cancelled counts, including draft and rejected) |
| OQ-176 | WBS element already on indent / PO lines: may it get a child element? | OPEN — proposed: refuse (WBS_IN_USE), like deactivation |
| OQ-177 | Withdraw or discard a submitted BoQ revision | OPEN — proposed: not now; approver rejects instead |
| OQ-178 | Budget figures on indent / PO screens visible without planning.boq.view | OPEN — proposed: allowed for now; confirm with client |
| OQ-179 | BoQ entry: second, table-style form (WBS code per row) besides the tree screen | CLOSED <today> — owner request: /planning/boq/lines, "Add lines (table)" on a Draft/Rejected revision; rows saved one by one through POST boq-revisions/:id/lines (same API rules); tree screen unchanged; web only |

## Client questions

CQ-01..CQ-78 drafted in chat; to be consolidated into docs/CLIENT-QUESTIONS.md.
| CQ-79 | Does an SPV/JV record its parent company / JV partners (with share %)? | OPEN |
| CQ-80 | Store structure: Project → Site → Store, or one store per site/project? | CLOSED — Project → Site → Store |
| CQ-82 | PO number `UIEPL/xxxx/xxxx/26-27`: what are the two middle parts? | OPEN |
| CQ-83 | PO sample shows tax lines and also "Inclusive of GST @ 18%": which applies? | OPEN |
| CQ-84..CQ-97 | Sample review questions (Indent book, PO format, Material List) drafted in chat; to be consolidated into docs/CLIENT-QUESTIONS.md | OPEN |
| CQ-98 | Item / category codes | ANSWERED (owner) — category IG-0001 auto; label "Category (Group)"; item ITM-000001 proposed |
| CQ-99 | HSN and GST rates per item | OPEN — may come in final Excel, else entered after import |
| CQ-100 | Tools, furniture, laptops, AC: stocked or assets? | ANSWERED (owner) — per-item option: Stock and issue / Stock only |
| CQ-101 | Plant Spares group "will give later" | ANSWERED (owner) — categories entered separately; rows without a known category skipped |
| CQ-107 | Material List: Group names in Sheet1 differ from "Abstrct" sheet — "Oil & Lubricants" vs "Lubricants & Oil"; not in Abstract: Water Supply & Plumbing (105), Tools (57), Shuttering material (15), Safety Items (14), Structural steel (6); probable typos "Safety material" (1), "Shutting Material" (1). Client to confirm final category list before import | OPEN — client |
| CQ-108 | Who approves a new vendor (VP like items, Purchase Manager, or no approval)? | OPEN — client |
| CQ-109 | Does the client have an existing vendor list (Excel) to import? | OPEN — client |
| CQ-110 | PO sample: what is the "xxx xxx xxx" line under the grand total (prepared-by name, signatory name, other)? | OPEN — client |
| CQ-111 | PO print date: sample uses dots (xx.xx.xxxx); system standard is DD-MM-YYYY (PD-014). Accept dashes? | OPEN — client |
| CQ-112 | Confirm default PO terms wording (Taxes, Payment terms, Delivery, Transportation "inclusive", quote PO No. in invoice, Unloading by us with prior intimation) and whether other clauses are needed | OPEN — client |
| CQ-113 | PO signature block: print signatory name/designation (e.g. final approver from the ladder) or blank "Authorised Signatory" only? | OPEN — client |
| CQ-114 | "Sign the duplicate copy": print two copies marked ORIGINAL / DUPLICATE? | OPEN — client |
| CQ-115 | WBS Master sample: company template (projects copy verticals) or one project's WBS? Is WBS defined per project? | OPEN — client |
| CQ-116 | WBS sample: rows .02–.06 give parent "UIEPL-INFRA", which does not exist (top row is "UIEPL-INFRA-2026"). Correct parent = UIEPL-INFRA-2026? | OPEN — client |
| CQ-117 | Which WBS level receives indents / issues — lowest level (level 4) only, or any level? | OPEN — client |
| CQ-118 | Planned quantities / budget per WBS element × item (BOQ): will they be provided? Needed for planned vs actual; without them only actuals are shown | OPEN — client |
| CQ-119 | Account Head, Cost Type, Statutory/Schedule Classification: fixed lists or free text? Used later by accounts? | OPEN — client |
| CQ-120 | Who creates WBS codes for new projects; may elements be renamed / moved after indents are booked to them? | OPEN — client |
| CQ-121 | WBS typos to confirm: "Primary Structural Tunnel Support Support" (.05.03), "Liasoning" (.01.01) | OPEN — client |
| CQ-122 | Employee Master: full list as Excel (all locations / sites), not a screenshot | OPEN — client |
| CQ-123 | Emp Code UIEPL/HO/###: directors have no code — assign codes? New joiners: client gives code, or system gives next number per location? | OPEN — client |
| CQ-124 | Extra employee fields: department, work location / site, phone, reporting manager, date of leaving? | OPEN — client |
| CQ-125 | Ladder roles (PM-Purchase, VP, ED, FD, MD) vs sample designations (Director, Director (HR & Admin), Director (Technical), Executive Director, AVP, GM(F&A), DGM-Fin.): who acts as VP, FD, MD? | OPEN — client |
| CQ-126 | SPV / JV employees: same master under own company, own code series? | OPEN — client |
| CQ-127 | Approval value basis: PO grand total incl. GST, or value before GST? | OPEN — client (default: net amount = lines after discount, excl. GST and charges, OQ-109; switchable per workflow) |
| CQ-128 | Band edges: exactly ₹2,00,000 / ₹10L / ₹25L / ₹50L fall in the lower band (≤)? | OPEN — client (default: yes) |
| CQ-129 | Original process statement mentions a "final GM signature": still needed after the ladder, or replaced by PD-008? | OPEN — client |
| CQ-130 | Same bands for every company / SPV / JV and every project? | OPEN — client (default: yes, per-company override possible) |
| CQ-131 | Reminder / escalation if an approver does not act within N days? Who covers approvers on leave? | OPEN — client (default: reminder on Home only, delegation by approver) |
| CQ-132 | Employee codes for the directors (missing in the staff sample). Employee Code is now mandatory (OQ-139), so import skips rows without one | OPEN |
| CQ-133 | Client BoQ sample / headings for BoQ import (prompt 4 uses the proposed headings until received) | OPEN — import built with WBS Code, Item Code, Quantity, Rate, Remarks |


## Defects

| ID | Defect | Status |
| --- | --- | --- |
| PDEF-001..005 | Demo-doc defects | WITHDRAWN |
| PDEF-006 | Assumed Genspark scaffold existed | CLOSED |
| PDEF-007 | CI failed pnpm 24 h release-age check | CLOSED |
| PDEF-008 | Laptop Node 20.20; project expects 22 | CLOSED — Node 22.23.3 installed |
| PDEF-009 | .prettierignore missing docs/client-inputs | CLOSED (G-02) |
| PDEF-010 | Exception filter validation payload | CLOSED (G-02) |
| PDEF-011 | G-02 prompt lost mid-run | CLOSED — parts committed separately |
| PDEF-012 | minimumReleaseAgeExclude added | CLOSED (G-02b) |
| PDEF-013 | formatINR/formatQty number-only | CLOSED (G-02c) |
| PDEF-014 | Permission check at build time | CLOSED (G-02d, G-03) |
| PDEF-015 | PendingScreen read permissions | CLOSED (G-02d) |
| PDEF-016 | Row action click also fires row click | CLOSED — browser checked |
| PDEF-017 | Rows not keyboard-accessible | CLOSED — browser checked |
| PDEF-018 | DIRECT_URL in local .env is a placeholder | CLOSED — real URL set |
| PDEF-019 | Login + users/roles not tested in a browser | CLOSED — browser test passed |
| PDEF-020 | REGISTER/CONTEXT not updated after G-01 | CLOSED |
| PDEF-021 | Hard-coded aria-labels in sidebar, top bar, breadcrumbs | CLOSED (G-04a2, 7e36ffa) |
| PDEF-022 | G-04a masters + audit log screens not tested in a browser | CLOSED — browser test passed |
| PDEF-023 | G-04b Part 4 not run (credits exhausted) | CLOSED — local checks, migrate status and browser test passed |
| PDEF-027 | Migration drop_code_sequences: duplicate folders from two migrate runs; Neon and repo out of step | CLOSED — only 20261014080823_drop_code_sequences kept in repo and Neon (d672e03, CI #41); no data lost |
| PDEF-028 | Unit dialog: Save/Cancel bar covered the Decimal places field (sticky footer + translate-centred dialog taller than half the screen) | FIXED — DialogContent scrolls itself (max-h + overflow-y-auto), 54066c1 |
| PDEF-029 | CI #46 failed at Test: two wrong examples in import-matching.spec.ts — (1) Flexible/Flexbule is 84.6%, below the 0.85 OQ-30 C threshold; (2) category test used two rows with the same description+size+unit, so the second was correctly flagged DUPLICATE_IN_FILE. Code correct | FIXED — examples changed (Flexble Pipe; Spanner Set) |
| PDEF-030 | (as before) | FIXED — CI #49 green on 120c503 |
| PDEF-031 | Import grid: no visible scroll bars, Issues column cut off on the right | FIXED — grid scrolls inside a 70dvh box with sticky header (cdf5fc1, CI #51) |
| PDEF-032 | View-only user saw Items menu but got Not authorised | FIXED — 4cd0a8a, CI #55 |
| PDEF-033 | Roles screen allowed global-only permissions on a role given below GLOBAL | FIXED — 7a5ed5e, CI #56 (ROLE_ASSIGNED_BELOW_GLOBAL) |
| PDEF-034 | schema.prisma comments above ItemCategory and Item held leftover find/replace text ("… becomes ///") | FIXED — f1f3e4e, CI #57 |
| PDEF-035 | permission-groups.test.ts picked the first Purchase row (Indents) to prove "no manage"; broke when purchase.indents.manage was added (CI #63). Test now finds screens by labelKey and checks Indents view/manage/approve | FIXED — G-07 |
| PDEF-036 | G-07 batch 2: indent-rules.spec.ts imported describe/expect/it from @jest/globals; repo uses Jest globals (@types/jest) and imports only `jest` from @jest/globals | FIXED |
| PDEF-037 | G-07 batch 3c: template strings written directly in JSX (indent-actions.tsx, [id]/page.tsx) broke react/jsx-no-literals; moved into helper functions, same as vendor screens | FIXED |
| PDEF-038 | Audit Log had no readable entity-type label for Indent (raw "Indent" missing from terminology.auditLog.entityTypes); Enquiry added at the same time | FIXED — G-08 batch 3a |
| PDEF-039 | G-08 batch 3b: print route saved under apps/web/app/(app)/(print)/ instead of apps/web/app/(print)/, so the print page was wrapped in the app shell | FIXED — 335b9c0 (CI #74) |
| PDEF-040 | preview.json (G-05b import preview test output with client material-list rows) committed at repo root in a public repo | FIXED — removed from tracking, added to .gitignore; still in Git history (history clean-up only if client requires) |
| PDEF-041 | Comparison save → 500: interactive transaction exceeded Prisma's 5 s default ("expired transaction") because each query round-trips to Neon US East; affected any multi-step write with audit (comparison create/finalise most). Fix: PrismaService transactionOptions maxWait 10 s, timeout 30 s, global | FIXED — 6b62344, CI #87 |
| PDEF-042 | G-11 batch 2a: purchase-order-math.spec.ts imported describe/expect/it from @jest/globals (repeat of PDEF-036); repo uses Jest globals | CLOSED — d776c06, CI #90 |
| PDEF-043 | Audit Log had no readable entity-type labels for Comparison and PurchaseOrder (terminology.auditLog.entityTypes stopped at Quotation; contracts already had both) | FIXED — G-11 batch 3a |
| PDEF-044 | Comparison PO edit could not add back lines removed in an earlier save (edit screen only had the saved lines; comparison-form refused the vendor because the edited PO counted as live); edit matched vendor GST/contact by GSTIN/name | FIXED — comparison-form accepts purchaseOrderId (ignored in live-PO check), edit page loads all chosen lines; PO response adds vendorGstRegistrationId, vendorContactId; no migration |
| PDEF-045 | G-12 2b (f196609): advance() only treated the immediately previous approver as covering a later level; a person holding a non-adjacent later role (e.g. VP+FD on a ₹30L PO) was asked to approve again. Breaks OQ-100 (b). Fix: pass all approvers of the cycle (approvedByIds) | FIXED — f382bba (CI #101) |
| PDEF-046 | LIVE_PURCHASE_ORDER_STATUSES listed only Draft/Submitted; DB index purchase_orders_one_live_per_comparison_vendor counts every status except Cancelled (OQ-83). Unused, corrected to match | FIXED — f382bba (CI #101) |
| PDEF-047 | 3c-1 spec imported describe/it/expect from @jest/globals and typed jest.fn<T>(); repo pattern imports only jest and uses untyped jest.fn() + mockResolvedValue | FIXED in 3c-1 before commit; rule: read an existing spec before writing a new one |
| PDEF-048 | Staff list (employee personal data) still in public repo history after 5348065 removed it (DPDP Act 2023, cf. PDEF-040) | ON HOLD — owner 16-11-2026; no more personal data to be committed |
| PDEF-049 | Web build on Hostinger needed webpack instead of the default Next.js builder | FIXED — d3b1d73 (`next build --webpack`) |
| PDEF-050 | Roles screen: WBS Progress reused planning.wbs.view, so planning.wbs.view / .manage were listed twice (permission-groups test failed 48 vs 50) | FIXED <today> — permission-groups.ts skips a screen whose permission an earlier screen already lists; G-15 p6 |
| PDEF-051 |  "Approval Matrix screen did not separate PO and BoQ ladders (PO shown as the generic 'Approval Matrix', 'Set up BoQ' button in the page header) | FIXED: page grouped by document, buttons per section, edit subtitle names the document — web only, commit " |

## Change requests

| ID | Change | Status |
| --- | --- | --- |
| CR-001 | Admin screen to edit theme (move theme to DB) | DEFERRED |
| CR-002 | Tailwind canonical classes: `x-[var(--token)]` → `x-(--token)` repo-wide | PROPOSED — role-form.tsx done by owner |

## Genspark runs (closed — manual from G-05, PD-039)

| Run | Model | Credits | Branch | Commit |
| --- | --- | --- | --- | --- |
| G-01 | DeepSeek V4 Pro | 636 | gen/G-01 | 4996308 |
| G-02 Part A | not recorded | 2,229 | gen/G-02 | f079af2 |
| G-02b | DeepSeek V4 Pro | 206 | gen/G-02 | 6bc46b9 |
| G-02c | DeepSeek V4 Pro | 147 | gen/G-02 | 546dccf |
| G-02d | DeepSeek V4 Pro | 380 | gen/G-02 | 71e00f6 |
| G-03 | Claude Sonnet 5 | 3,074 | gen/G-03 | 343af17 |
| G-04a | Claude Sonnet 5 | 3,805 | gen/G-04a | dd0d383 |
| G-04a2 | DeepSeek V4 Pro | 80 | gen/G-04a2 | 7e36ffa |
| G-04b | Claude Sonnet 5 | 6,115 (stopped before Part 4) | gen/G-04b | 9f9e1b1 |
| G-05b-1 | Preview on real file: 509 rows read, 3 ready / 0 warning / 506 error — errors due to empty Unit and Category masters, not code | VERIFIED |
| G-05b-2a | Import and bulk approve API | DONE — 05210c8 + 120c503, CI #49 |
| G-05b-2b | Import screen (upload, summary, unmatched pickers, editable grid, Check again, Import, results, Import from Excel button) | DONE — 860f8ca, CI #50; scroll fix PDEF-031 |
| G-11-1 | PO contracts, schema, migration 20261031121444_purchase_orders | DONE — 3e1dba8, CI #89 |
| G-11-2a | PO errors, rules, GST math (CGST/SGST/IGST split) + tests, mapper | DONE — d776c06, CI #90 |
| G-11-2b | PO service, controller, module (list, detail, create, edit, submit, cancel) | DONE — 1f37edd, CI #91 |
| G-11-2c | PO option lists (form, comparison, comparison-form, vendor, vendor-details, item) | DONE — d9e54fd, CI #92 |
| G-11-3a | PO list + detail screens, status chip, PDEF-043 | DONE — 4a18d20, CI #93 |
| G-11-3b | PO new/edit form (comparison + direct), chooser, live CGST/SGST/IGST preview, Edit button | DONE — b1b4f93, CI #94 |
| G-11-3c-A | PO Submit / Cancel buttons; "Create PO: <vendor>" on finalised comparison | DONE — c2a96e4, CI #96; merged to main |
| G-15 | e949e3e, 53d0646, 1854bbf, 0503c80, 927afbb, 92fdcb2, 804a684, 1db0dde (CI #138); migrations g15_wbs, g15_boq, g15_wbs_links applied to test Neon 02-01-2027; merged to main (fast-forward) |


## Build plan — G-12 (PD-054, PD-055)

| Batch | Scope | Status |
| --- | --- | --- |
| G-12 b2a | Migration po_status_checks (status CHECK for Approved/Rejected/Superseded + approval CHECK); Approval matrix API (/api/approval-workflows): list current, get any version, form-options (active roles excl. ADMINISTRATOR, active companies), save = new version, old kept not current, immediate (OQ-107 a), audit; error WORKFLOW_CHANGED | DONE — f2be738 (CI #99) |
| G-12 b2b | Migration amountBasis on approval_workflows (NET_AMOUNT default / GRAND_TOTAL, OQ-109); Submit: no workflow → refused (OQ-104, OQ-115); route fixed from current workflow (company override else all companies, OQ-105, OQ-108), levels whose amount is below the PO value on the version's basis; approver = active role holder on PO's project (OQ-103, OQ-110), pick when several; route membership grants view of that PO; maker submit (OQ-98 b); same approver (OQ-94 c, OQ-113); Administrator never approves (OQ-106); approve/reject (remarks); Rejected editable + resubmit same number, date locked (OQ-111, OQ-116); cancel Draft/Submitted/Rejected, closes open steps (OQ-112); notification rows only (OQ-114) | DONE — f196609 (CI #100); PDEF-045/046 fix f382bba (CI #101) |
| G-12 b2c-1 | Migration notification_po_cancelled; On hold at Approve when no holder, re-check of open levels inside user/role saves (one holder = auto, else On hold + maker/admin notices) (OQ-99, OQ-117, OQ-118); Administrator reassign (Pending/On hold) and route to higher role (On hold, later workflow role, reason) (OQ-119); cancel notifies current approver (OQ-112); route response: routed role/reason, admin block | IN PROGRESS |
| G-12 b2c-2 | Delegation (OQ-120, OQ-121) | PLANNED |
| G-12 b3 | Screens: Approval matrix; route panel + disabled Submit note on PO; bell + Home approvals list | PLANNED |
| G-12 merge | ff-merge dev/G-12 to main after browser test | PLANNED |
