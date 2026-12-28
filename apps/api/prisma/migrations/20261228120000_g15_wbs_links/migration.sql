-- G-15 prompt 5 (PD-057, W-6): the WBS element on indent and purchase order lines.
-- Enquiry, comparison and comparison-PO lines reach the indent line through their existing links.

-- AlterTable
ALTER TABLE "indent_lines" ADD COLUMN     "wbsNodeId" UUID;

-- AlterTable
ALTER TABLE "purchase_order_lines" ADD COLUMN     "wbsNodeId" UUID;

-- CreateIndex
CREATE INDEX "indent_lines_wbsNodeId_idx" ON "indent_lines"("wbsNodeId");

-- CreateIndex
CREATE INDEX "purchase_order_lines_wbsNodeId_idx" ON "purchase_order_lines"("wbsNodeId");

-- AddForeignKey
ALTER TABLE "indent_lines" ADD CONSTRAINT "indent_lines_wbsNodeId_fkey" FOREIGN KEY ("wbsNodeId") REFERENCES "wbs_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_wbsNodeId_fkey" FOREIGN KEY ("wbsNodeId") REFERENCES "wbs_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
