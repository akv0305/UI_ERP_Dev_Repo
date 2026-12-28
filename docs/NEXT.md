# NEXT
dev/G-15, G-15 prompt 4 (PD-057, design docs/G-15-WBS-BOQ.md): BoQ screen (Planning → BoQ), BoQ Excel import (contract boq-import.ts, API apps/api/src/boq/import, screen), BoQ read endpoints, BoQ choice on the Approval matrix screen. No schema change, no new permission. Prompt 1 = e949e3e, prompt 2 = 53d0646, prompt 3 = 1854bbf.
Decisions: PD-057, OQ-166..OQ-174. Next free: PD-058 · CQ-134 · OQ-175 · PDEF-050 · CR-003. Open: CQ-133 (BoQ import headings).
Not built: Home "Waiting for my approval" shows no BoQ rows and a BoQ notification opens nothing. An approver opens Planning → BoQ and needs planning.boq.view (proposed as the next small prompt).
Unverified: migrations 20261228090000_g15_wbs and 20261228100000_g15_boq not run against any database; no browser or live API test; CI not run. The PO approval service has no spec of its own: retest PO submit / approve / reject / on hold in the browser.
Owner before the next prompt: migrate, typecheck, lint, test, browser test (BoQ create / lines / submit / approve / new revision, BoQ import, Approval matrix for PO and BoQ, WBS), CI. Roles other than Administrator need the BoQ permissions ticked.
Next: G-15 prompt 5 (WBS on indent / direct-PO lines, budget warning, remaining in-use checks).
Carried over from G-14, not checked: batch 4e (employee import error wording); user audit snapshot keys of the employee import.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
