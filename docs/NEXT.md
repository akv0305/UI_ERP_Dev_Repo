# NEXT
dev/G-14 at 7919539 (4d, CI #127): Employee import screen in apps/web (route /hr/employees/import, "Import from Excel" button on the employees list for hr.employees.manage, wording in terminology.employeeImport). Browser tested by owner. No API, contract or migration change.
Decisions: PD-056, PD-042, OQ-91, OQ-136, OQ-137, OQ-145, OQ-148, OQ-151–165. No open OQ. Next free OQ-166.
Next batch 4e (web, wording only): employee-specific messages for IMPORT_HEADER_NOT_FOUND, IMPORT_NO_ROWS, IMPORT_TOO_MANY_ROWS in terminology.employees.apiErrors (the shared messages in terminology.apiErrors mention items); check VALIDATION_ERROR message for a weak temporary password.
Still unverified: user audit snapshot keys of the import vs toUserAuditSnapshot (user.service.ts, output not yet received); OQ-165 row in REGISTER.md must be a single line (check: Select-String -Pattern '^files show typos' prints nothing).
After 4e: owner confirms whether G-14 is complete (then ff-merge into main, PD-039).
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
