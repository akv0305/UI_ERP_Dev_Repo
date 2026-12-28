# PATTERNS — copy the reference, never invent (verify content at the commit)
| Work | Reference |
| --- | --- |
| List screen | apps/web/app/(app)/hr/designations/ (page.tsx container, designations-list-client.tsx, designation-dialog.tsx) |
| Form / new / detail | apps/web/app/(app)/hr/employees/employee-form.tsx, new/page.tsx, [id]/page.tsx |
| Screen wording | hr/employees/_components/employee-text.ts + apps/web/config/terminology.ts |
| Import screen | apps/web/app/(app)/masters/items/import/item-import-client.tsx; employees: apps/web/app/(app)/hr/employees/import/employee-import-client.tsx |
| Controller | apps/api/src/hr/employees.controller.ts |
| Service | apps/api/src/hr/employees.service.ts |
| Mapper | apps/api/src/hr/employees.mapper.ts |
| Errors | apps/api/src/hr/hr-errors.ts; base common/errors/api-error.ts |
| Excel import (API) | apps/api/src/items/import/ (xlsx-reader, import-sheet, import-matching, item-import.service/controller/errors) |
| Excel import, employees (API) | apps/api/src/hr/import/ (employee-import-dates, -sheet, -matching, -errors, employee-import.service/controller); reads files with items/import/xlsx-reader.ts (dateCells option) |
| Excel import (contract) | packages/contracts/src/item-import.ts |
| Excel import, employees (contract) | packages/contracts/src/employee-import.ts |
| Entity contract | packages/contracts/src/hr.ts; permissions.ts; index.ts |
| Master codes (gapless) | apps/api/src/masters/code-series.ts |
| Document numbers | apps/api/src/documents/document-number.ts |
| Audit | apps/api/src/audit/audit.service.ts, audit-action.ts |
| Scope / access | apps/api/src/masters/scope.ts, access/access.service.ts |
| User from employee | apps/api/src/hr/employee-users.service.ts, employee-user-rules.ts; auth/password.service.ts |
| Dates (IST) | apps/api/src/hr/hr-dates.ts |
| Validation pipe | apps/api/src/common/pipes/zod-validation.pipe.ts |
| Spec | apps/api/src/hr/employees.service.spec.ts + masters/test-harness.ts (PDEF-047) |
| Spec, import service | apps/api/src/items/import/item-import.service.spec.ts; apps/api/src/hr/import/employee-import.service.spec.ts |
| Module wiring | apps/api/src/hr/hr.module.ts |
| Tree master (parent/children), copy from template | apps/api/src/wbs/ (wbs-nodes.service.ts + spec, inTreeOrder in wbs.mapper.ts) |
| Tree screen (expand/collapse, node dialog) | apps/web/app/(app)/planning/_components/wbs-tree-table.tsx, wbs-node-dialog.tsx; apps/web/lib/wbs-tree.ts |
| Excel import, hierarchy (API + screen) | apps/api/src/wbs/import/; packages/contracts/src/wbs-import.ts; apps/web/app/(app)/planning/_components/wbs-import-client.tsx |
| Approval route for a second document type | apps/api/src/boq/boq-approvals.service.ts, boq-reconcile.ts; purchase-order-approvals/approval-steps.ts, approval-route.ts |
| Approval route panel and actions for a second document type (screen) | apps/web/app/(app)/planning/boq/_components/boq-approval-route-section.tsx, boq-actions.tsx |
| WBS element and budget warning on document lines | apps/api/src/wbs/line-wbs.ts; packages/contracts/src/budget.ts; apps/web/app/(app)/purchase/_components/ |
