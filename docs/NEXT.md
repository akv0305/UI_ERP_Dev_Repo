# NEXT
main = G-15 (WBS, BoQ, budget warnings, WBS Progress, approval matrix by document). Test env migrated 02-01-2027. Next: browser test on test env, then the next module.
BoQ table entry (OQ-179) <commit>: /planning/boq/lines — browser test with the G-15 list
dev/G-15 complete (PD-057, design docs/G-15-WBS-BOQ.md): p1 e949e3e, p2 53d0646, p3 1854bbf, p4 0503c80, p5 927afbb, p6 <this commit> (WBS Progress view, PD-005; PDEF-050).
Decisions: PD-057, OQ-166..OQ-174. Open: OQ-175..OQ-178, CQ-133 (BoQ import headings). Next free: PD-058 · CQ-134 · OQ-179 · PDEF-051 · CR-003.
Owner test on dev DB first: pnpm --filter @uie/api exec prisma migrate dev (applies g15_wbs, g15_boq, g15_wbs_links; must not create a new migration). Tick planning / BoQ permissions on non-Administrator roles. Create a BoQ workflow on Approval matrix before BoQ submit.
Browser test: WBS template + import; project WBS copy / add / deactivate; BoQ lines, import, submit, approve, reject, new revision; indent and direct / comparison PO with WBS + over-budget warning; WBS Progress. RETEST PO submit / approve / reject / on hold (PO approval service changed in p3, no spec).
Not built: Home "Waiting for my approval" has no BoQ rows; a BoQ notification opens nothing (approver uses Planning → BoQ). Proposed as the first G-16 batch.
Merge (after test): pnpm db:deploy on Neon PROD (DIRECT_URL + DATABASE_URL of prod, apps/api/.env renamed) BEFORE git merge --ff-only dev/G-15 into main; Hostinger redeploys. Rollback: tag pre-g15 / branch backup/main-before-g15.
Carried over from G-14, not checked: batch 4e (employee import error wording); user audit snapshot keys of the employee import.
On hold (do not touch): PO print (OQ-132), approval delegation (OQ-120/121), PDEF-048.
Approval Matrix page grouped by document type (PDEF-051)