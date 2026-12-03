# NEXT
dev/G-14: 0600435 (4c-2a, CI #125) + batch 4c-2b (employee-import-errors, EmployeeImportPreviewFields in contracts, employee-import.service + controller, hr.module wiring, service spec, PATTERNS rows; commit/CI to be recorded). Then 4d: Employee import screen (apps/web). No migration in 4c.
Decisions: PD-056, PD-042, OQ-91, OQ-136, OQ-137, OQ-145, OQ-148, OQ-151–165. No open OQ for 4c. Permission hr.employees.manage on the chosen company.
4c-2b files: packages/contracts/src/employee-import.ts (+EmployeeImportPreviewFields); apps/api/src/hr/import/{employee-import-errors,employee-import.service,employee-import.controller}.ts + employee-import.service.spec.ts; apps/api/src/hr/hr.module.ts; docs/PATTERNS.md.
API: POST employees/import/preview (multipart: file, companyId, createUsers "true"/"false") · POST employees/import/check · POST employees/import (commit; temporaryPassword when createUsers). Skipped rows: employeeNo and code null.
4d reads (all UNREAD): apps/web/app/(app)/masters/items/import/* ; apps/web/app/(app)/hr/employees/* (list page, _components/employee-text.ts); apps/web/config/terminology.ts; how the web app calls the API for multipart upload (read the items import client first).
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
