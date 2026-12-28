import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  CreateWbsTemplateRequest,
  PagedWbsTemplatesResponse,
  UpdateWbsTemplateRequest,
  WbsTemplateListQuery,
  WbsTemplateResponse,
} from '@uie/contracts';
import type { AccessContext } from '../access/access-context';
import { auditActionFor } from '../audit/audit-action';
import { AuditService } from '../audit/audit.service';
import { nextCode, WBS_TEMPLATE_SERIES } from '../masters/code-series';
import { notFound, pageOf } from '../masters/master-helpers';
import { PrismaService } from '../prisma/prisma.service';
import {
  assertCanManageWbsTemplates,
  assertCanViewWbsTemplates,
  canManageWbsTemplates,
} from './wbs-access';
import { toWbsTemplateAuditSnapshot, toWbsTemplateResponse } from './wbs.mapper';

const ENTITY = 'WBS template';

@Injectable()
export class WbsTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    query: WbsTemplateListQuery,
    access: AccessContext,
  ): Promise<PagedWbsTemplatesResponse> {
    assertCanViewWbsTemplates(access);

    const where: Prisma.WbsTemplateWhereInput = {};

    if (query.search !== undefined && query.search.length > 0) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { name: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive === 'true';
    }

    const [total, templates] = await Promise.all([
      this.prisma.wbsTemplate.count({ where }),
      this.prisma.wbsTemplate.findMany({
        where,
        orderBy: [{ [query.sortBy]: query.sortDir }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    const manage = canManageWbsTemplates(access);

    return pageOf(
      templates.map((template) => toWbsTemplateResponse(template, manage)),
      total,
      query,
    );
  }

  async get(id: string, access: AccessContext): Promise<WbsTemplateResponse> {
    assertCanViewWbsTemplates(access);

    const template = await this.prisma.wbsTemplate.findUnique({ where: { id } });

    if (template === null) {
      throw notFound(ENTITY);
    }

    return toWbsTemplateResponse(template, canManageWbsTemplates(access));
  }

  async create(
    request: CreateWbsTemplateRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsTemplateResponse> {
    assertCanManageWbsTemplates(access);

    const created = await this.prisma.$transaction(async (tx) => {
      const code = await nextCode(tx, WBS_TEMPLATE_SERIES);
      const template = await tx.wbsTemplate.create({
        data: { code, name: request.name, createdById: actorId, updatedById: actorId },
      });

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: 'CREATE',
        entityType: 'WbsTemplate',
        entityId: template.id,
        before: null,
        after: toWbsTemplateAuditSnapshot(template),
      });

      return template;
    });

    return toWbsTemplateResponse(created, true);
  }

  async update(
    id: string,
    request: UpdateWbsTemplateRequest,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsTemplateResponse> {
    const existing = await this.requireManageable(id, access);

    if (existing.name === request.name) {
      return toWbsTemplateResponse(existing, true);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const template = await tx.wbsTemplate.update({
        where: { id },
        data: { name: request.name, updatedById: actorId },
      });

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: 'UPDATE',
        entityType: 'WbsTemplate',
        entityId: id,
        before: toWbsTemplateAuditSnapshot(existing),
        after: toWbsTemplateAuditSnapshot(template),
      });

      return template;
    });

    return toWbsTemplateResponse(updated, true);
  }

  async deactivate(
    id: string,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsTemplateResponse> {
    return this.setActive(id, false, actorId, access);
  }

  async reactivate(
    id: string,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsTemplateResponse> {
    return this.setActive(id, true, actorId, access);
  }

  /**
   * A template is retired as a whole: its elements stay as they are, and while it is inactive it
   * cannot be copied and takes no new or reactivated elements.
   */
  private async setActive(
    id: string,
    isActive: boolean,
    actorId: string,
    access: AccessContext,
  ): Promise<WbsTemplateResponse> {
    const existing = await this.requireManageable(id, access);

    if (existing.isActive === isActive) {
      return toWbsTemplateResponse(existing, true);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const template = await tx.wbsTemplate.update({
        where: { id },
        data: { isActive, updatedById: actorId },
      });

      await this.audit.record(tx, {
        actorUserId: actorId,
        action: auditActionFor(existing.isActive, template.isActive),
        entityType: 'WbsTemplate',
        entityId: id,
        before: toWbsTemplateAuditSnapshot(existing),
        after: toWbsTemplateAuditSnapshot(template),
      });

      return template;
    });

    return toWbsTemplateResponse(updated, true);
  }

  private async requireManageable(id: string, access: AccessContext) {
    assertCanManageWbsTemplates(access);

    const template = await this.prisma.wbsTemplate.findUnique({ where: { id } });

    if (template === null) {
      throw notFound(ENTITY);
    }

    return template;
  }
}
