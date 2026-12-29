# G-15 — WBS & material BoQ (PD-057)

Branch dev/G-15. Owner answers W-1..W-8 = OQ-166..OQ-173 in docs/REGISTER.md.

## Goal
A WBS per project (copied from a shared template library or built by hand), a material budget (BoQ) on its
leaf elements, the WBS element carried on indent and purchase order lines, and a computed Planning view.

## Decisions
| # | OQ | Decision |
| --- | --- | --- |
| W-1 (a) | OQ-166 | BoQ = MATERIAL budget: Item Master items with qty + rate on WBS leaf nodes. Client contract BoQ / rate analysis / RA billing = later phase (out of scope). |
| W-2 (a) | OQ-167 | WBS Template library shared by all companies (code WBT-0001, gapless). A project's WBS is copied from a template, only while the project has no WBS nodes. Editing the project WBS never changes the template. |
| W-3 (a) | OQ-168 | Max 4 levels, level derived from parent (level 1 has no parent). BoQ lines only on leaf nodes (active, no active children). Cannot add a child under a node that has BoQ lines. No deletes; deactivate refused while active children exist (and later while BoQ / open indent / PO lines use it); reactivate refused while parent inactive. |
| W-4 (b) | OQ-169 | Budget check = WARNING only, never blocks. |
| W-5 | OQ-170 | BoQ approval through the existing approval ladder by BoQ value (Approval Workflows); a ladder with one level = single approval. Revisions: latest APPROVED counts; a new revision replaces it only when approved; old APPROVED becomes SUPERSEDED. |
| W-6 | OQ-171 | Once a project has an APPROVED BoQ, every new/edited indent line and direct-PO line needs a WBS leaf; enquiry/comparison/comparison-PO lines inherit from the indent line. Existing documents untouched. |
| W-7 | OQ-172 | Client file errors (e.g. parent "UIEPL-INFRA" that does not exist) are RED in import; fixable in the file or in the import grid then "Check again". |
| W-8 | OQ-173 | Account Head / Ledger Group, Cost Type Category, Indian Statutory / Schedule Classification = optional free text (max 200). |

## WBS
- WbsTemplate: code WBT-0001 (advisory lock 50_006), name (max 120), active flag. Managed only by GLOBAL assignments.
- WbsNode: belongs to a template OR a project; code (max 40, unique per template/project ignoring case),
  name (max 200), level 1-4, accountHead / costType / classification (W-8), sortOrder, active flag.
- Code format: trimmed and uppercased; letters, digits and / . _ - ; no spaces (`WBS_CODE_PATTERN`).
- Code, parent and level never change after create.
- API (`apps/api/src/wbs/`):
  - `/api/wbs-templates` list, get, create, update, `:id/deactivate`, `:id/reactivate`.
  - `/api/wbs-templates/:id/nodes` GET tree, POST; `/:nodeId` PATCH, `/:nodeId/deactivate`, `/:nodeId/reactivate`.
  - `/api/projects/:projectId/wbs` GET tree; `/nodes` and `/nodes/:nodeId...` as above; `/copy-template` POST.
- Tree response: FLAT list in display order (depth first, siblings by sortOrder then code) with `level` and
  `parentId`, plus `canManage`. Flat rows suit the existing table screens.
- Copy: ACTIVE template nodes only, hierarchy kept (a node under an inactive parent is not copied), one
  transaction, one audit row per node (`copiedFromTemplate`). Needs planning.wbs.manage on the project and
  planning.wbsTemplates.view.
- Error codes: DUPLICATE_CODE, CODE_IMMUTABLE, HAS_ACTIVE_CHILDREN, PARENT_INACTIVE, INVALID_WBS_PARENT,
  WBS_MAX_LEVEL, WBS_NOT_EMPTY (`WBS_ERROR_CODES`).
- Writes to one tree are serialised by an advisory lock on the template/project id.
- In-use checks are marked `// G-15 prompt 3/5: in-use check` in `wbs-nodes.service.ts`.

## BoQ
- Material budget lines (item, quantity Decimal(18,3), rate Decimal(18,4), remarks) on WBS leaf nodes (W-1, W-3).
- Line amount rounded half-up to paisa, then summed; arithmetic server-side (PD-006).
- Approval by BoQ value through Approval Workflows; revisions and SUPERSEDED as in W-5.
- Tables `boq_revisions` (DRAFT, SUBMITTED, APPROVED, REJECTED, SUPERSEDED; one open and one approved per
  project) and `boq_lines` (unique revision + element + item). Migration 20261228100000_g15_boq.
- API (`apps/api/src/boq/`): GET `projects/:projectId/boq` (approved + open, node totals, canManage);
  POST `projects/:projectId/boq/draft`; `boq-revisions/:id` GET, `/lines` POST, `/lines/:lineId` PATCH,
  `/lines/:lineId/remove`, `/submit`, `/approve`, `/reject`, `/approval-route` (+ `/reassign`,
  `/route-higher`). Contract `boq.ts`.
- Approval: workflow document type BOQ; `ApprovalStep` belongs to a PO or a BoQ revision (CHECK). Same route
  functions and rules as PO (OQ-94..OQ-119). Amount = subtotal for either amount basis.
  `boq-approvals.service.ts` mirrors the PO approval service; shared step helpers are in
  `purchase-order-approvals/approval-steps.ts`; user / role saves re-check BoQ levels (`boq-reconcile.ts`).
- WBS: an element with lines of a DRAFT / SUBMITTED / REJECTED / APPROVED revision cannot be deactivated or
  given a child (WBS_IN_USE).

## Links to existing modules
- Indent lines and direct-PO lines carry the WBS leaf once the project has an APPROVED BoQ (W-6).
- Enquiry, comparison and comparison-PO lines inherit it from the indent line.
- Budget check warns only (W-4).
- Columns `wbsNodeId` on `indent_lines` and `purchase_order_lines` only (migration 20261228120000).
  Rules and figures in `apps/api/src/wbs/line-wbs.ts`; shared arithmetic in contract `budget.ts`.
- Endpoints: GET `indents/wbs-options`, POST `indents/budget`; the same two under `purchase-orders`.
- Figures per element + item: BoQ = latest APPROVED; indented = lines of indents not CANCELLED (approved
  quantity once set); ordered = lines of APPROVED POs (amount before GST, after discount); the document being
  viewed is left out. `overBudget`: indent by quantity against indented, PO by quantity or amount against
  ordered. An item not in the BoQ has budget 0.
- In use: an element on a line of an indent not CANCELLED, or of a PO not CANCELLED / SUPERSEDED, cannot be
  deactivated (WBS_IN_USE).
- Planning view (PD-005): computed from documents, nothing stored.

## Imports
- WBS import headings: ERP WBS Code | Parent WBS Code | WBS Level | Element Name / Execution Description |
  Account Head / Ledger Group | Cost Type Category | Indian Statutory / Schedule Classification.
  Parent blank or "None" = level 1. File errors are RED, fixable in the file or the grid + "Check again" (W-7).
- WBS import API (`apps/api/src/wbs/import/`): POST `wbs/import/preview`, `wbs/import/check`, `wbs/import`;
  body carries templateId OR projectId; target must be active and have no element; manage permission of
  the target. Contract `wbs-import.ts`. ERP WBS Code, Parent WBS Code and Element Name columns required.
  5 MB / 2,000 rows. Every rule is RED today (no yellow code). A row under a red row is red. Parents may
  stand anywhere in the file; rows that are each other's parent are red (PARENT_CYCLE).
- Screens: `/planning/wbs-templates/[id]/import`, `/planning/wbs/import?projectId=`.
- BoQ import headings (proposed, CQ-133): WBS Code | Item Code | Quantity | Rate | Remarks.
- BoQ import API (`apps/api/src/boq/import/`): POST `boq/import/preview`, `boq/import/check`, `boq/import`;
  body carries projectId; planning.boq.manage on the project. Contract `boq-import.ts`. WBS Code, Item Code
  and Quantity columns required. 5 MB / 2,000 rows. Into the DRAFT / REJECTED revision; revision 0 is created
  when the project has none; refused while SUBMITTED, or when approved without a new revision. A blank rate
  is the only yellow code (saved as 0).
- Screen: `/planning/boq/import?projectId=`.
- BoQ screen `/planning/boq?projectId=&view=approved|draft`. Its pick lists: GET `boq/projects`,
  `boq/item-options`, `projects/:projectId/boq/wbs` (BoQ permissions only).

## Permissions
| Code | Scope |
| --- | --- |
| planning.wbs.view / planning.wbs.manage | project scope (GLOBAL / COMPANY / PROJECT); out of scope = 404, view only = 403 |
| planning.wbsTemplates.view | an assignment at any scope |
| planning.wbsTemplates.manage | GLOBAL only (`GLOBAL_ONLY_PERMISSIONS`) |

## Prompt plan
Breakdown of 2, 3, 5 and 6 is proposed; each prompt's own text is binding.
- [x] 1. Design docs; WBS schema, contracts, permissions, API (no screens)
- [x] 2. WBS and WBS Template screens; WBS import (no schema change)
- [x] 3. BoQ backend: schema, revisions, approval ladder, in-use checks
- [x] 4. BoQ screens and BoQ import
- [x] 5. WBS on indent / direct-PO lines, budget warning, remaining in-use checks
- [x] 6. Planning view (PD-005)

## Existing patterns
Read on dev/G-15 before prompt 1 (at d3b1d73).

### Screens (apps/web/app/(app)/)
- List: `hr/designations/page.tsx` (container: `getCurrentPermissions`, `apiGet`), `designations-list-client.tsx`
  (`PageHeader`, `FilterBar`, `DataTable`, `useMasterList` and `StatusToggle` from `masters/_components/`).
- Dialog: `hr/designations/designation-dialog.tsx` (`Dialog` + `FormLayout`, `apiRequest`, `messageForApiError`).
- Form / new / detail: `hr/employees/employee-form.tsx`, `new/page.tsx`, `[id]/page.tsx`, `[id]/employee-actions.tsx`.
- Wording: `apps/web/config/terminology.ts`. Gating: `apps/web/lib/auth/permissions.ts`, `require-permission.ts`.

### API (apps/api/src/)
- `hr/designations.controller.ts`, `.service.ts`, `.mapper.ts`, `.service.spec.ts`, `designation-access.ts`,
  `hr/employees.service.ts`, `hr/hr-errors.ts`, `hr/hr.module.ts`; `common/errors/api-error.ts`.
- Scope: `masters/scope.ts` (`assertVisible`, `assertManageable`), `access/access-context.ts`.
- Audit: `audit/audit.service.ts` (`record`, `recordMany`). Specs: `masters/test-harness.ts`.
- Codes: `masters/code-series.ts` (`CodeSeries`, `lockSeries`, `nextNumber`, `nextCode`; lock keys 50_001..50_006).
- Document numbers: `documents/document-number.ts` (`takeNextNumber`, table document_series, enum `DocumentType`).

### Imports
- Items: `items/import/` (`xlsx-reader`, `import-sheet`, `import-matching`, `item-import.service/controller`):
  POST `items/import/preview`, `items/import/check`, `items/import`. Contract `item-import.ts`. Screen
  `masters/items/import/item-import-client.tsx`.
- Employees: `hr/import/` (`employee-import-sheet/-matching/-dates/-errors`, service, controller), same three
  endpoints under `employees/import`. Contract `employee-import.ts`. Screen `hr/employees/import/employee-import-client.tsx`.
- Limits 5 MB / 2,000 rows. Preview reads the file; check re-sends the grid as JSON; commit re-checks inside the
  transaction; ERROR rows are skipped, WARNING rows import.

### Approval engine (prompt 3)
- `purchase-order-approvals/approval-route.ts` (pure): `routeAmount`, `applicableLevels`, `candidatesFor`,
  `noApproverProblem`, `advance`, `planSubmit`, `reconcileStep`.
- `purchase-order-approvals.service.ts`: `planSubmit`, `writeSubmit`, `planApprove`, `writeApprove`, `planReject`,
  `writeReject`, `closeOpenSteps`, `isOnRoute`, `route`, `planReassign`, `planRouteHigher`, `writeReassign`,
  `reconcileOpenSteps` (also called from users, roles and employees services).
- `approval-workflows/` (matrix API, permissions administration.approvalMatrix.view / .manage).
- schema.prisma: `enum ApprovalDocumentType { PURCHASE_ORDER }`; `ApprovalWorkflow.documentType` of that enum;
  contract `APPROVAL_DOCUMENT_TYPES` in `approval-workflows.ts`.
- Since prompt 3 `purchaseOrderId` is nullable and `boqRevisionId` was added (below was read before it):
- `ApprovalStep.purchaseOrderId` is NOT NULL with FK to PurchaseOrder; `@@unique([purchaseOrderId, cycleNo, levelNo])`;
  partial unique index `approval_steps_one_open_per_po` (PENDING / ON_HOLD), migration 20261105141750.
- PO side: `PurchaseOrder.approvalWorkflowId`, `approvalCycle`, `approvalSteps`.
- For BoQ, PO-specific today: the enum, `ApprovalStep.purchaseOrderId` and its indexes, `Notification.purchaseOrderId`,
  PO-named `NotificationKind` values, `ApprovalSubject`, the service's `documentType: 'PURCHASE_ORDER'` filter,
  the inbox and notification queries, and contract `ApprovalInboxItem.purchaseOrder`.

### Notifications and "awaiting me"
- `notifications/notifications.controller.ts`: GET `notifications`, GET `notifications/unread-count`, POST
  `notifications/read-all`, POST `notifications/:id/read`; GET `approvals/awaiting-me`
  (`approval-inbox.service.ts`, `notifications.service.ts`).
- `Notification`: userId, kind, purchaseOrderId?, approvalStepId?, createdAt, readAt?.
- Web: `components/shell/notification-bell.tsx`, `lib/notification-text.ts`, `app/(app)/home/page.tsx`,
  `purchase/purchase-orders/[id]/approval-route-section.tsx`.

### Navigation and permission groups
- `apps/web/config/navigation.ts` group `planning`: `wbs` (/planning/wbs, planning.wbs.view), `wbsTemplates`
  (/planning/wbs-templates, planning.wbsTemplates.view).
- `apps/web/lib/permission-groups.ts` builds rows from navigation (`<screen>.view/.manage/.approve`);
  `permission-groups.test.ts` requires every code in `ALL_PERMISSIONS` exactly once.

### Document line links (prompt 5)
- `EnquiryLine.indentLineId` -> IndentLine.
- `QuotationLine.enquiryLineId` -> EnquiryLine.
- `ComparisonLine.enquiryLineId` -> EnquiryLine; `ComparisonLine.quotationLineId?` -> QuotationLine.
- `PurchaseOrderLine.comparisonLineId?` -> ComparisonLine. Chain: PO line -> comparisonLine -> enquiryLine -> indentLine.
- Direct PO (`PurchaseOrder.source = DIRECT`): `comparisonLineId` is null, no indent link, only `itemId`.

## Deviations
Prompt 1:
- Added beyond the design: no new or reactivated element, and no copy, when the project or template is inactive
  (PARENT_INACTIVE, as PD-034). A template is deactivated as a whole; its elements are not touched.
- Second menu entry "WBS Templates" with a placeholder page: needed because permission rows come from navigation.
- Screen wording for the new error codes and audit field names is left to prompt 2.

Prompt 2:
- Added `GET /api/wbs/projects` (planning.wbs.view): active projects for the Project WBS dropdown. The Projects
  master API needs masters permissions, so it could not be used.
- Project chosen by a dropdown on the screen (`?projectId=`), auto-chosen when there is only one, as the indent
  form does. The top-bar context is not used (indent screens do not use it either).
- Import routes have no route permission: it depends on the target, so the service checks it.
- The parent column is required in the file (without it every row would become level 1).
- Unknown parent codes are listed above the grid; corrected by typing in the grid (no pick list).
- Expand / collapse rules are in `apps/web/lib/wbs-tree.ts` (web tests run from lib); the tree component is in
  `app/(app)/planning/_components/`.
- "Copy from template" lists the first 100 active templates by name.

Prompt 3:
- Added a menu entry "BoQ" with a placeholder page (permission rows come from navigation), and wording for the
  BOQ document type, BoQ notifications and WBS_IN_USE, because the new codes reach existing screens.
- BoQ notifications reuse APPROVAL_PENDING / APPROVAL_ON_HOLD / APPROVER_NEEDED (worded for BoQ when the row
  has a BoQ); new kinds BOQ_APPROVED and BOQ_REJECTED.
- The inbox returns BoQ steps in separate lists (`boqAwaitingMe`, `boqOnHold`), so PO items are unchanged.
- No cancel / discard of a BoQ revision and no recall after Submit: neither was asked for.
- Quantity decimals follow the item's unit (as indents).
- Submit re-checks that there is at least one line, not each item again (an item deactivated after it was added,
  or copied from the approved revision, stays).
- Reactivating a child under an element that has BoQ lines is also refused (leaf rule).
- Screen wording for the BoQ error codes is left to prompt 4.

For prompt 4:
- Home shows no BoQ rows yet, and a BoQ notification opens nothing (there is no BoQ page).
- The Approval matrix screen can show and edit a BOQ workflow but cannot create the first one; its
  "override / all companies" logic does not look at the document type.

Prompt 4:
- Three read endpoints added to the BoQ API (projects, item options, WBS tree): the existing ones need WBS or
  indent permissions, which a BoQ user may not have.
- The PO approval route panel and actions do not work unchanged with a BoQ, so they were copied into
  `planning/boq/_components/`; PO files are untouched (their text helpers are imported).
- Approval matrix: a Document dropdown on the new / override page and a "Set up BoQ workflow" button;
  "all companies" and overrides are now worked out per document.
- Import also refuses an approved BoQ with no open revision (create the new revision first).
- A rejected revision can be imported into, as its lines are editable. Status shows Rejected.
- Home rows and the notification link for BoQ were not in the prompt 4 text: still not built.

Prompt 5:
- There is no "closed" indent or PO status, so "open" = not cancelled (PO: nor superseded).
- A new child under an element that is on indent / PO lines is not refused (only deactivation was asked for);
  those saved lines then sit on a non-leaf and are re-checked when next edited.
- The rule runs on indent and PO create / update only. Submit does not re-check, so saved documents stay valid.
- A comparison PO takes the element from the indent line as it is at each save; it may be empty when the
  indent was raised before the BoQ was approved, and is then not refused.
- Wording is one `lineWbs` block used by both forms. There were no indent / PO service specs: added.

Prompt 6:
- API GET `projects/:projectId/wbs/progress` (planning.wbs.view, read-only); contract `wbs-progress.ts`;
  arithmetic `apps/api/src/wbs/wbs-progress.ts`, service `wbs-progress.service.ts`. Nothing stored (PD-005).
- Screen `/planning/wbs-progress` (menu Planning → WBS Progress, permission planning.wbs.view).
- Elements roll up AMOUNTS only (BoQ, ordered, balance, % ordered by amount): items under an element have
  different units. Quantities (BoQ, indented, ordered, balance, % ordered by quantity) are shown per element × item.
- Balance = BoQ − ordered (budgetStatusOf with amount '0'). Ordered = APPROVED POs, before GST, after discount.
  Indented = indents not CANCELLED (same rule as the budget warning, prompt 5).
- Received / Issued show "—" until Stores is built.
- `budgetStatusOf` (contract budget.ts) now takes the figures without wbsNodeId / itemId; callers unchanged.
- permission-groups.ts lists each permission once: WBS Progress reuses planning.wbs.view, so it has no row on
  the Roles screen (PDEF-050). navigation.test.ts expects 2 Planning items for planning.wbs.view.
- The spec covers the arithmetic only, not the service roll-up or access checks.
- Built by GenCode (P6a API, P6b screen) without checks; typecheck / test fixes and docs done by hand.
After prompt 6 (owner request, OQ-179): table entry of BoQ lines at /planning/boq/lines (boq-lines-entry-client.tsx); web only, reuses BoqItemPicker and the line API; blank rows ignored; all rows validated before any is saved; rows the API refuses stay with their error.