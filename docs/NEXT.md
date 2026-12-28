# NEXT
dev/G-15, G-15 prompt 2 (PD-057, design docs/G-15-WBS-BOQ.md): WBS Templates screens (list, dialog, detail tree), Project WBS screen (tree, add/edit/deactivate, copy from template), WBS Excel import API (apps/api/src/wbs/import, contract wbs-import.ts) and import screens, GET /api/wbs/projects. No schema change. Prompt 1 = e949e3e.
Decisions: PD-057, OQ-166..OQ-174. Next free: PD-058 · CQ-134 · OQ-175 · PDEF-050 · CR-003. Open: CQ-133 (BoQ import headings).
Unverified: migration 20261228090000_g15_wbs (prompt 1) not run against any database; screens and import not tested in a browser or against a live API; no real client WBS file read; CI not run.
Owner before the next prompt: migrate, typecheck, lint, test, browser test (templates, project WBS, copy, both imports, view-only and project-scoped users), CI. Roles other than Administrator need the planning permissions ticked.
Next: G-15 prompt 3 (BoQ backend).
Carried over from G-14, not checked: batch 4e (employee import error wording); user audit snapshot keys of the employee import.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
