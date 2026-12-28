-- CreateTable
CREATE TABLE "wbs_templates" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdById" UUID NOT NULL,
    "updatedById" UUID NOT NULL,

    CONSTRAINT "wbs_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wbs_nodes" (
    "id" UUID NOT NULL,
    "templateId" UUID,
    "projectId" UUID,
    "parentId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" SMALLINT NOT NULL,
    "accountHead" TEXT,
    "costType" TEXT,
    "classification" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdById" UUID NOT NULL,
    "updatedById" UUID NOT NULL,

    CONSTRAINT "wbs_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wbs_templates_code_key" ON "wbs_templates"("code");

-- CreateIndex
CREATE INDEX "wbs_nodes_parentId_idx" ON "wbs_nodes"("parentId");

-- CreateIndex
CREATE INDEX "wbs_nodes_templateId_idx" ON "wbs_nodes"("templateId");

-- CreateIndex
CREATE INDEX "wbs_nodes_projectId_idx" ON "wbs_nodes"("projectId");

-- AddForeignKey
ALTER TABLE "wbs_templates" ADD CONSTRAINT "wbs_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wbs_templates" ADD CONSTRAINT "wbs_templates_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "wbs_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "wbs_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written (G-15). Prisma cannot express expression or partial indexes, or CHECK constraints.
-- A node belongs to a template or to a project, never both, never neither.
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_owner_check" CHECK (
  ("templateId" IS NULL) <> ("projectId" IS NULL)
);
-- Max 4 levels; level 1 has no parent and only level 1 (PD-057, W-3).
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_level_check" CHECK ("level" BETWEEN 1 AND 4);
ALTER TABLE "wbs_nodes" ADD CONSTRAINT "wbs_nodes_root_check" CHECK (
  ("level" = 1) = ("parentId" IS NULL)
);

-- Code unique within one template and within one project, ignoring case.
CREATE UNIQUE INDEX "wbs_nodes_template_code_lower_key"
  ON "wbs_nodes" ("templateId", lower("code")) WHERE "templateId" IS NOT NULL;
CREATE UNIQUE INDEX "wbs_nodes_project_code_lower_key"
  ON "wbs_nodes" ("projectId", lower("code")) WHERE "projectId" IS NOT NULL;
