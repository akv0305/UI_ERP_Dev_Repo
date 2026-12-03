# NEXT
dev/G-14: 036a175 (docs, CI #124) + batch 4c-2a (date option on the xlsx reader, DOJ parser, employee sheet reader, row matching + specs; commit/CI to be recorded). Next: 4c-2b — employee-import-errors, employee-import.service + controller, hr.module wiring, EmployeeImportPreviewFields in contracts (multipart companyId + createUsers), specs, PATTERNS.md rows. No screens, no migration.
Decisions: PD-056, PD-042, OQ-91, OQ-136, OQ-137, OQ-145, OQ-148, OQ-151–164. Open: OQ-165 (implausible DOJ years). Permission hr.employees.manage.
4c-2a files: packages/contracts/src/employee-import.ts (+normalizeImportEmail, isEmailPlaceholder); apps/api/src/items/import/xlsx-reader.ts (+dateCells option, xlsx-reader.spec.ts); apps/api/src/hr/import/{employee-import-dates,employee-import-sheet,employee-import-matching}.ts + specs.
4c-2b reads: 4c-2a files at their SHA; apps/api/src/items/import/{item-import.service,item-import.controller,item-import-errors}.ts + item-import.service.spec.ts (full); apps/api/src/hr/{employees.service,employee-users.service,employee-user-rules,hr-errors,hr-dates,hr.module}.ts; masters/{code-series,test-harness,scope}.ts; audit/audit.service.ts; auth/password.service.ts; apps/api/package.json (UNREAD).
Then: 4d import screen.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
