# NEXT
dev/G-14 at 9a3f9cb (4c-1, CI #123). Next: batch 4c-2 — Employee Excel import API (contract done in 4c-1; no screens, no migration). Proposed split: 4c-2a sheet reader, matching, errors + specs; 4c-2b service, controller, module wiring + specs.
Decisions: PD-056, PD-042, OQ-91, OQ-136, OQ-137, OQ-145, OQ-148, OQ-151–163. Open: OQ-164. Permission hr.employees.manage.
Read: packages/contracts/src/{employee-import,item-import,hr,permissions,auth,audit,validators,masters,index}.ts;
apps/api/src/items/import/* (service, controller, import-sheet, xlsx-reader, import-matching, item-import-errors, 3 specs);
apps/api/src/hr/{employees.service,employees.controller,employees.mapper,hr-errors,employee-users.service,employee-users.controller,employee-user-rules,hr-dates,hr.module}.ts ;
masters/{code-series,test-harness,scope,master-helpers}.ts ; audit/audit.service.ts ; auth/password.service.ts ; employees.service.spec.ts.
Then: 4d import screen.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
