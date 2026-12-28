# NEXT
dev/G-15, G-15 prompt 3 (PD-057, design docs/G-15-WBS-BOQ.md): material BoQ backend. Migration 20261228100000_g15_boq (boq_revisions, boq_lines, approval_steps / notifications for BoQ), contract boq.ts, API apps/api/src/boq, BoQ approval through the existing ladder, permissions planning.boq.view / .manage, WBS in-use check, BoQ placeholder menu page. No BoQ screens. Prompt 1 = e949e3e, prompt 2 = 53d0646.
Decisions: PD-057, OQ-166..OQ-174. Next free: PD-058 · CQ-134 · OQ-175 · PDEF-050 · CR-003. Open: CQ-133 (BoQ import headings).
Unverified: migrations 20261228090000_g15_wbs and 20261228100000_g15_boq not run against any database; no browser or live API test; CI not run. The PO approval service has no spec of its own: retest PO submit / approve / reject / on hold in the browser.
Owner before the next prompt: migrate, typecheck, lint, test, browser test (PO approval unchanged, WBS), CI. Roles other than Administrator need the new permissions ticked.
Next: G-15 prompt 4 (BoQ screens and BoQ import), including Approval matrix for BOQ, Home and bell for BoQ.
Carried over from G-14, not checked: batch 4e (employee import error wording); user audit snapshot keys of the employee import.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
