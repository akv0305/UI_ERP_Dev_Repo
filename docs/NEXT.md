# NEXT
dev/G-15, G-15 prompt 5 (PD-057, design docs/G-15-WBS-BOQ.md): WBS element on indent and PO lines (comparison PO inherits it from the indent line), BoQ budget warnings, WBS in-use check. Migration 20261228120000_g15_wbs_links. Prompt 1 = e949e3e, 2 = 53d0646, 3 = 1854bbf, 4 = 0503c80.
Decisions: PD-057, OQ-166..OQ-174. Next free: PD-058 · CQ-134 · OQ-175 · PDEF-050 · CR-003. Open: CQ-133 (BoQ import headings).
Not built: Home "Waiting for my approval" shows no BoQ rows and a BoQ notification opens nothing (an approver opens Planning → BoQ and needs planning.boq.view).
Unverified: migrations 20261228090000_g15_wbs, 20261228100000_g15_boq and 20261228120000_g15_wbs_links not run against any database; no browser or live API test; CI not run.
Owner before the next prompt: migrate, typecheck, lint, test, browser test (indent create / edit / approve, direct PO, comparison PO, over-budget warning, WBS deactivate, BoQ), CI. The code needs the new migration before it runs.
Next: G-15 prompt 6 (Planning view, PD-005).
Carried over from G-14, not checked: batch 4e (employee import error wording); user audit snapshot keys of the employee import.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
