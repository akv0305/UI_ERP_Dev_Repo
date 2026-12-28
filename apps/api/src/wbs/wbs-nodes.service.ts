import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma, WbsNode } from '@prisma/client';
import {
  MAX_WBS_LEVEL,
  type CreateWbsNodeRequest,
  type UpdateWbsNodeRequest,
  type WbsNodeResponse,
  type WbsProjectOptionsResponse,
  type WbsTreeResponse,
} from '@uie/contracts';
import type { AccessContext } from '../access/access-context';
import { auditActionFor } from '../audit/audit-action';
import { AuditService } from '../audit/audit.service';
import { codeLabel } from '../auth/auth.mapper';
import { hasActiveChildren, parentInactive } from '../masters/hierarchy-errors';
import {
  assertCodeUnchanged,
  duplicateCode,
  notFound,
  sameSnapshot,
} from '../masters/master-helpers';
import { assertManageable, assertVisible, canManage, idFilter } from '../masters/scope';
import { PrismaService } from '../prisma/prisma.service';
import {
  assertCanManageWbsTemplates,
  assertCanViewWbsTemplates,
  canManageWbsTemplates,
  PROJECT_WBS_PERMISSIONS,
} from './wbs-access';
import {
  guardWbsCode,
  invalidWbsParent,
  wbsInUse,
  wbsMaxLevel,
  wbsNotEmpty,
  wbsUsedByDocuments,
} from './wbs-errors';
import { inTreeOrder, toWbsNodeAuditSnapshot, toWbsNodeResponse } from './wbs.mapper';

const ENTITY = 'WBS element';

/** A WBS tree belongs to a template or to a project, never both. */
export type WbsOwnerRef = { templateId: string } | { projectId: string };

export interface WbsOwner {
  /** Filter and foreign key of this tree's nodes. */
  key: WbsOwnerRef;
  kind: 'template' | 'project';
  id: string;
  /** For the audit row; templates belong to no company. */
  companyId: string | null;
  isActive: boolean;
  canManage: boolean;
}

/**
 * Serialises writes to one tree until the transaction ends, so the checks made inside it (empty
 * project, active children, parent state) cannot be overtaken by a concurrent save.
 */
export async function lockTree(tx: Pick<Prisma.TransactionClient, '$executeRaw'>, ownerId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`wbs:${ownerId}`})::bigint)`;
}

@Injectable()
export class WbsNodesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Active projects (of active companies) whose WBS the user may view or manage. */
  async projectOptions(access: AccessContext): Promise<WbsProjectOptionsResponse> {
    const covered = await access.accessibleProjectIds([
      PROJECT_WBS_PERMISSIONS.view,
      PROJECT_WBS_PERMISSIONS.manage,
    ]);
    const projects = await this.prisma.project.findMany({
      where: { id: idFilter(covered), isActive: true, company: { isActive: true } },
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
      select: { id: true, code: true, name: true, companyId: true },
    });

    return {
      items: projects.map((project) => ({
        id: project.id,
        label: codeLabel(project.code, project.name),
        companyId: project.companyId,
      })),
    };
  }

  async tree(ref: WbsOwnerRef, access: AccessContext): Promise<WbsTreeResponse> {
    const owner = await this.requireOwner(ref, access, 'view');
    const nodes = await this.prisma.wbsNode.findMany({ where: owner.key });

    return { items: inTreeOrder(nodes).map(toWbsNodeResponse), canManage: owner.canManage };
  }

  async add(
    ref: WbsOwnerRef,
    request: CreateWbsNodeRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsNodeResponse> {
    const owner = await this.requireOwner(ref, access, 'manage');

    if (!owner.isActive) {
      throw parentInactive(owner.kind);
    }

    const created = await guardWbsCode(() =>
      this.prisma.$transaction(async (tx) => {
        await lockTree(tx, owner.id);

        const level = await this.levelUnder(tx, owner, request.parentId);
        const same = await tx.wbsNode.findFirst({
          where: { ...owner.key, code: { equals: request.code, mode: 'insensitive' } },
          select: { id: true },
        });

        if (same !== null) {
          throw duplicateCode();
        }

        const node = await tx.wbsNode.create({
          data: {
            ...owner.key,
            parentId: request.parentId,
            level,
            code: request.code,
            name: request.name,
            accountHead: request.accountHead,
            costType: request.costType,
            classification: request.classification,
            sortOrder: request.sortOrder,
            createdById: actorId,
            updatedById: actorId,
          },
        });

        await this.audit.record(tx, {
          actorUserId: actorId,
          action: 'CREATE',
          entityType: 'WbsNode',
          entityId: node.id,
          companyId: owner.companyId,
          before: null,
          after: toWbsNodeAuditSnapshot(node),
        });

        return node;
      }),
    );

    return toWbsNodeResponse(created);
  }

  /** Text fields and sortOrder only: code, parent and level never change. */
  async update(
    ref: WbsOwnerRef,
    nodeId: string,
    request: UpdateWbsNodeRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsNodeResponse> {
    const owner = await this.requireOwner(ref, access, 'manage');

    const updated = await this.prisma.$transaction(async (tx) => {
      await lockTree(tx, owner.id);

      const existing = await this.requireNode(tx, owner, nodeId);

      assertCodeUnchanged(request.code, existing.code);

      const changes = {
        name: request.name,
        accountHead: request.accountHead,
        costType: request.costType,
        classification: request.classification,
        sortOrder: request.sortOrder,
      };

      if (
        sameSnapshot(
          toWbsNodeAuditSnapshot(existing),
          toWbsNodeAuditSnapshot({ ...existing, ...changes }),
        )
      ) {
        return existing;
      }

      const node = await tx.wbsNode.update({
        where: { id: nodeId },
        data: { ...changes, updatedById: actorId },
      });

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: 'UPDATE',
        entityType: 'WbsNode',
        entityId: nodeId,
        companyId: owner.companyId,
        before: toWbsNodeAuditSnapshot(existing),
        after: toWbsNodeAuditSnapshot(node),
      });

      return node;
    });

    return toWbsNodeResponse(updated);
  }

  async deactivate(
    ref: WbsOwnerRef,
    nodeId: string,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsNodeResponse> {
    return this.setActive(ref, nodeId, false, actorId, access);
  }

  async reactivate(
    ref: WbsOwnerRef,
    nodeId: string,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsNodeResponse> {
    return this.setActive(ref, nodeId, true, actorId, access);
  }

  /** Copies the active elements of a template to a project that has none (W-2). */
  async copyTemplate(
    projectId: string,
    templateId: string,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsTreeResponse> {
    const owner = await this.requireOwner({ projectId }, access, 'manage');

    assertCanViewWbsTemplates(access);

    if (!owner.isActive) {
      throw parentInactive(owner.kind);
    }

    const template = await this.prisma.wbsTemplate.findUnique({ where: { id: templateId } });

    if (template === null) {
      throw notFound('WBS template');
    }

    if (!template.isActive) {
      throw parentInactive('template');
    }

    const copies = await guardWbsCode(() =>
      this.prisma.$transaction(async (tx) => {
        await lockTree(tx, projectId);

        // Inactive elements count too: the project must have no WBS element at all.
        if ((await tx.wbsNode.count({ where: { projectId } })) > 0) {
          throw wbsNotEmpty();
        }

        const source = await tx.wbsNode.findMany({
          where: { templateId, isActive: true },
          orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }, { code: 'asc' }],
        });
        // Parents come first (ordered by level), so each child finds its parent's new id.
        const newIds = new Map<string, string>();
        const data: Prisma.WbsNodeCreateManyInput[] = [];

        for (const node of source) {
          const parentId = node.parentId === null ? null : newIds.get(node.parentId);

          if (parentId === undefined) {
            continue;
          }

          const id = randomUUID();

          newIds.set(node.id, id);
          data.push({
            id,
            projectId,
            parentId,
            code: node.code,
            name: node.name,
            level: node.level,
            accountHead: node.accountHead,
            costType: node.costType,
            classification: node.classification,
            sortOrder: node.sortOrder,
            createdById: actorId,
            updatedById: actorId,
          });
        }

        await tx.wbsNode.createMany({ data });

        const created = await tx.wbsNode.findMany({ where: { projectId } });

        await this.audit.recordMany(
          tx,
          created.map((node) => ({
            actorUserId: actorId,
            action: 'CREATE' as const,
            entityType: 'WbsNode' as const,
            entityId: node.id,
            companyId: owner.companyId,
            before: null,
            after: { ...toWbsNodeAuditSnapshot(node), copiedFromTemplate: template.code },
          })),
        );

        return created;
      }),
    );

    return { items: inTreeOrder(copies).map(toWbsNodeResponse), canManage: true };
  }

  private async setActive(
    ref: WbsOwnerRef,
    nodeId: string,
    isActive: boolean,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsNodeResponse> {
    const owner = await this.requireOwner(ref, access, 'manage');

    const updated = await this.prisma.$transaction(async (tx) => {
      await lockTree(tx, owner.id);

      const existing = await this.requireNode(tx, owner, nodeId);

      if (existing.isActive === isActive) {
        return existing;
      }

      if (isActive) {
        await this.assertCanReactivate(tx, owner, existing);
      } else {
        await this.assertCanDeactivate(tx, existing);
      }

      const node = await tx.wbsNode.update({
        where: { id: nodeId },
        data: { isActive, updatedById: actorId },
      });

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: auditActionFor(existing.isActive, node.isActive),
        entityType: 'WbsNode',
        entityId: nodeId,
        companyId: owner.companyId,
        before: toWbsNodeAuditSnapshot(existing),
        after: toWbsNodeAuditSnapshot(node),
      });

      return node;
    });

    return toWbsNodeResponse(updated);
  }

  private async assertCanDeactivate(tx: Prisma.TransactionClient, node: WbsNode): Promise<void> {
    const activeChildren = await tx.wbsNode.count({
      where: { parentId: node.id, isActive: true },
    });

    if (activeChildren > 0) {
      throw hasActiveChildren('WBS elements');
    }

    await this.assertNoBoqLines(tx, node.id);

    await this.assertNoOpenDocumentLines(tx, node.id);
  }

  private async assertCanReactivate(
    tx: Prisma.TransactionClient,
    owner: WbsOwner,
    node: WbsNode,
  ): Promise<void> {
    if (!owner.isActive) {
      throw parentInactive(owner.kind);
    }

    if (node.parentId !== null) {
      const parent = await this.requireNode(tx, owner, node.parentId);

      if (!parent.isActive) {
        throw parentInactive('parent WBS element');
      }

      // The parent may have been given BoQ lines while this child was inactive (leaf rule, W-3).
      await this.assertNoBoqLines(tx, parent.id);
    }
  }

  /** Lines of indents not cancelled, or of purchase orders not cancelled or superseded. */
  private async assertNoOpenDocumentLines(
    tx: Prisma.TransactionClient,
    nodeId: string,
  ): Promise<void> {
    const used = await tx.wbsNode.count({
      where: {
        id: nodeId,
        OR: [
          { indentLines: { some: { indent: { status: { not: 'CANCELLED' } } } } },
          {
            purchaseOrderLines: {
              some: { purchaseOrder: { status: { notIn: ['CANCELLED', 'SUPERSEDED'] } } },
            },
          },
        ],
      },
    });

    if (used > 0) {
      throw wbsUsedByDocuments();
    }
  }

  /** BoQ lines of any revision that is not superseded keep the element a leaf and in place. */
  private async assertNoBoqLines(tx: Prisma.TransactionClient, nodeId: string): Promise<void> {
    const used = await tx.wbsNode.count({
      where: {
        id: nodeId,
        boqLines: { some: { revision: { status: { not: 'SUPERSEDED' } } } },
      },
    });

    if (used > 0) {
      throw wbsInUse();
    }
  }

  /** Level of a new element: 1 without a parent, else parent + 1 (W-3). */
  private async levelUnder(
    tx: Prisma.TransactionClient,
    owner: WbsOwner,
    parentId: string | null,
  ): Promise<number> {
    if (parentId === null) {
      return 1;
    }

    const parent = await tx.wbsNode.findFirst({ where: { ...owner.key, id: parentId } });

    if (parent === null) {
      throw invalidWbsParent();
    }

    if (!parent.isActive) {
      throw parentInactive('parent WBS element');
    }

    if (parent.level >= MAX_WBS_LEVEL) {
      throw wbsMaxLevel(MAX_WBS_LEVEL);
    }

    await this.assertNoBoqLines(tx, parent.id);

    return parent.level + 1;
  }

  private async requireNode(
    tx: Prisma.TransactionClient,
    owner: WbsOwner,
    nodeId: string,
  ): Promise<WbsNode> {
    const node = await tx.wbsNode.findFirst({ where: { ...owner.key, id: nodeId } });

    if (node === null) {
      throw notFound(ENTITY);
    }

    return node;
  }

  /** Templates: GLOBAL-shared permissions. Projects: 404 out of scope, 403 view-only. */
  async requireOwner(
    ref: WbsOwnerRef,
    access: AccessContext,
    mode: 'view' | 'manage',
  ): Promise<WbsOwner> {
    if ('templateId' in ref) {
      if (mode === 'manage') {
        assertCanManageWbsTemplates(access);
      } else {
        assertCanViewWbsTemplates(access);
      }

      const template = await this.prisma.wbsTemplate.findUnique({
        where: { id: ref.templateId },
        select: { id: true, isActive: true },
      });

      if (template === null) {
        throw notFound('WBS template');
      }

      return {
        key: { templateId: template.id },
        kind: 'template',
        id: template.id,
        companyId: null,
        isActive: template.isActive,
        canManage: canManageWbsTemplates(access),
      };
    }

    const project = await this.prisma.project.findUnique({
      where: { id: ref.projectId },
      select: { id: true, companyId: true, isActive: true },
    });

    if (project === null) {
      throw notFound('Project');
    }

    const target = { projectId: project.id, companyId: project.companyId };

    if (mode === 'manage') {
      assertManageable(access, PROJECT_WBS_PERMISSIONS, target, 'Project');
    } else {
      assertVisible(access, PROJECT_WBS_PERMISSIONS, target, 'Project');
    }

    return {
      key: { projectId: project.id },
      kind: 'project',
      id: project.id,
      companyId: project.companyId,
      isActive: project.isActive,
      canManage: canManage(access, PROJECT_WBS_PERMISSIONS, target),
    };
  }
}
