# NEXT
dev/G-15, G-15 prompt 1 (PD-057, design docs/G-15-WBS-BOQ.md): WBS schema + migration 20261228090000_g15_wbs, contracts wbs.ts, permissions planning.wbs.manage / planning.wbsTemplates.view / .manage, API apps/api/src/wbs (templates, template and project nodes, copy template), placeholder menu page WBS Templates. No screens.
Decisions: PD-057, OQ-166..OQ-174. Next free: PD-058 · CQ-134 · OQ-175 · PDEF-050 · CR-003. Open: CQ-133 (BoQ import headings).
Unverified: the migration has not been run against any database (owner: apply it and check Prisma reports no drift); no browser or live API test; CI not run.
Owner before the next prompt: migrate, typecheck, lint, test, browser check (Planning menu, Roles screen permissions), CI. Roles other than Administrator need the new permissions ticked.
Next: G-15 prompt 2 (WBS and WBS Template screens, WBS import).
Carried over from G-14, not checked in this prompt: batch 4e (employee import error wording); user audit snapshot keys of the employee import.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
