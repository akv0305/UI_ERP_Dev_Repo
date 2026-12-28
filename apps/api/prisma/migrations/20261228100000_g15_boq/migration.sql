-- CreateEnum
CREATE TYPE "BoqRevisionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'SUPERSEDED');

-- AlterEnum (the new values are not used in this migration, so one migration is enough)
ALTER TYPE "ApprovalDocumentType" ADD VALUE 'BOQ';
ALTER TYPE "NotificationKind" ADD VALUE 'BOQ_APPROVED';
ALTER TYPE "NotificationKind" ADD VALUE 'BOQ_REJECTED';

-- AlterTable
ALTER TABLE "approval_steps" ADD COLUMN     "boqRevisionId" UUID,
ALTER COLUMN "purchaseOrderId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "boqRevisionId" UUID;

-- CreateTable
CREATE TABLE "boq_revisions" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "revisionNo" SMALLINT NOT NULL,
    "status" "BoqRevisionStatus" NOT NULL DEFAULT 'DRAFT',
    "subtotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "approvalWorkflowId" UUID,
    "approvalCycle" SMALLINT NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMPTZ(3),
    "submittedById" UUID,
    "approvedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdById" UUID NOT NULL,
    "updatedById" UUID NOT NULL,

    CONSTRAINT "boq_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "boq_lines" (
    "id" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "wbsNodeId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "rate" DECIMAL(18,4) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "remarks" TEXT,

    CONSTRAINT "boq_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "boq_revisions_projectId_revisionNo_key" ON "boq_revisions"("projectId", "revisionNo");

-- CreateIndex
CREATE INDEX "boq_lines_wbsNodeId_idx" ON "boq_lines"("wbsNodeId");

-- CreateIndex
CREATE INDEX "boq_lines_itemId_idx" ON "boq_lines"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "boq_lines_revisionId_wbsNodeId_itemId_key" ON "boq_lines"("revisionId", "wbsNodeId", "itemId");

-- CreateIndex
CREATE UNIQUE INDEX "approval_steps_boqRevisionId_cycleNo_levelNo_key" ON "approval_steps"("boqRevisionId", "cycleNo", "levelNo");

-- AddForeignKey
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_boqRevisionId_fkey" FOREIGN KEY ("boqRevisionId") REFERENCES "boq_revisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_boqRevisionId_fkey" FOREIGN KEY ("boqRevisionId") REFERENCES "boq_revisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_revisions" ADD CONSTRAINT "boq_revisions_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_revisions" ADD CONSTRAINT "boq_revisions_approvalWorkflowId_fkey" FOREIGN KEY ("approvalWorkflowId") REFERENCES "approval_workflows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_revisions" ADD CONSTRAINT "boq_revisions_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_revisions" ADD CONSTRAINT "boq_revisions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_revisions" ADD CONSTRAINT "boq_revisions_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_lines" ADD CONSTRAINT "boq_lines_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "boq_revisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_lines" ADD CONSTRAINT "boq_lines_wbsNodeId_fkey" FOREIGN KEY ("wbsNodeId") REFERENCES "wbs_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "boq_lines" ADD CONSTRAINT "boq_lines_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (G-15). Prisma cannot express partial indexes or CHECK constraints.
-- Per project: one open revision, one approved revision (PD-057, W-5).
CREATE UNIQUE INDEX "boq_revisions_one_open_per_project"
  ON "boq_revisions" ("projectId") WHERE "status" IN ('DRAFT', 'SUBMITTED', 'REJECTED');
CREATE UNIQUE INDEX "boq_revisions_one_approved_per_project"
  ON "boq_revisions" ("projectId") WHERE "status" = 'APPROVED';
ALTER TABLE "boq_revisions" ADD CONSTRAINT "boq_revisions_values_check" CHECK (
      "revisionNo" >= 0 AND "subtotal" >= 0 AND "approvalCycle" >= 0
  AND ("status" = 'DRAFT' OR ("submittedAt" IS NOT NULL AND "approvalWorkflowId" IS NOT NULL))
  AND ("status" NOT IN ('APPROVED', 'SUPERSEDED') OR "approvedAt" IS NOT NULL)
);
ALTER TABLE "boq_lines" ADD CONSTRAINT "boq_lines_values_check" CHECK (
      "quantity" > 0 AND "rate" >= 0 AND "amount" >= 0
);
-- An approval route belongs to a purchase order or a BoQ revision, never both.
ALTER TABLE "approval_steps" ADD CONSTRAINT "approval_steps_document_check" CHECK (
  ("purchaseOrderId" IS NULL) <> ("boqRevisionId" IS NULL)
);
CREATE UNIQUE INDEX "approval_steps_one_open_per_boq"
  ON "approval_steps" ("boqRevisionId") WHERE "status" IN ('PENDING', 'ON_HOLD');
