import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  AddBoqLineRequest,
  ApproveBoqRequest,
  CreateBoqDraftRequest,
  IndentItemOptionsQuery,
  ReassignApproverRequest,
  RejectBoqRequest,
  RouteToHigherRoleRequest,
  SubmitBoqRequest,
  UpdateBoqLineRequest,
  type ApprovalRouteResponse,
  type BoqRevisionResponse,
  type IndentItemOptionsResponse,
  type ProjectBoqResponse,
  type WbsProjectOptionsResponse,
  type WbsTreeResponse,
} from '@uie/contracts';
import type { Request } from 'express';
import { accessOf, actorIdOf } from '../auth/actor-id';
import { RequirePermissions } from '../auth/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { BoqService } from './boq.service';

/** Pick lists of the BoQ screens; they need no Masters, Indent or WBS permission. */
@Controller('boq')
export class BoqLookupsController {
  constructor(private readonly boq: BoqService) {}

  @Get('projects')
  @RequirePermissions('planning.boq.view')
  projects(@Req() request: Request): Promise<WbsProjectOptionsResponse> {
    return this.boq.projectOptions(accessOf(request));
  }

  /** Same shape as the indent item picker: approved, active items. */
  @Get('item-options')
  @RequirePermissions('planning.boq.manage')
  itemOptions(
    @Query(new ZodValidationPipe(IndentItemOptionsQuery)) query: IndentItemOptionsQuery,
  ): Promise<IndentItemOptionsResponse> {
    return this.boq.itemOptions(query);
  }
}

/** The BoQ of one project; the service checks the permission against that project. */
@Controller('projects/:projectId/boq')
export class ProjectBoqController {
  constructor(private readonly boq: BoqService) {}

  @Get()
  @RequirePermissions('planning.boq.view')
  get(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Req() request: Request,
  ): Promise<ProjectBoqResponse> {
    return this.boq.forProject(projectId, accessOf(request));
  }

  /** The project's WBS, for the BoQ tree. */
  @Get('wbs')
  @RequirePermissions('planning.boq.view')
  wbs(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Req() request: Request,
  ): Promise<WbsTreeResponse> {
    return this.boq.wbsTree(projectId, accessOf(request));
  }

  @Post('draft')
  @RequirePermissions('planning.boq.manage')
  createDraft(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body(new ZodValidationPipe(CreateBoqDraftRequest)) body: CreateBoqDraftRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.createDraft(projectId, body, actorIdOf(request), accessOf(request));
  }
}

@Controller('boq-revisions')
export class BoqRevisionsController {
  constructor(private readonly boq: BoqService) {}

  /** Also open to an approver of the revision, so no permission here (OQ-103). */
  @Get(':id')
  get(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.get(id, accessOf(request), actorIdOf(request));
  }

  @Get(':id/approval-route')
  approvalRoute(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<ApprovalRouteResponse> {
    return this.boq.approvalRoute(id, accessOf(request), actorIdOf(request));
  }

  @Post(':id/lines')
  @RequirePermissions('planning.boq.manage')
  addLine(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(AddBoqLineRequest)) body: AddBoqLineRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.addLine(id, body, actorIdOf(request), accessOf(request));
  }

  @Patch(':id/lines/:lineId')
  @RequirePermissions('planning.boq.manage')
  updateLine(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('lineId', new ParseUUIDPipe()) lineId: string,
    @Body(new ZodValidationPipe(UpdateBoqLineRequest)) body: UpdateBoqLineRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.updateLine(id, lineId, body, actorIdOf(request), accessOf(request));
  }

  @Post(':id/lines/:lineId/remove')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.boq.manage')
  removeLine(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('lineId', new ParseUUIDPipe()) lineId: string,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.removeLine(id, lineId, actorIdOf(request), accessOf(request));
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.boq.manage')
  submit(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(SubmitBoqRequest)) body: SubmitBoqRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.submit(id, body, actorIdOf(request), accessOf(request));
  }

  /** Authority comes from being the assigned approver, not a permission (OQ-92, OQ-103). */
  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(ApproveBoqRequest)) body: ApproveBoqRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.approve(id, body, actorIdOf(request), accessOf(request));
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(RejectBoqRequest)) body: RejectBoqRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.reject(id, body, actorIdOf(request), accessOf(request));
  }

  /** Administrator only (OQ-118); checked in the service. */
  @Post(':id/approval-route/reassign')
  @HttpCode(HttpStatus.OK)
  reassignApprover(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(ReassignApproverRequest)) body: ReassignApproverRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.reassignApprover(id, body, actorIdOf(request), accessOf(request));
  }

  /** Administrator only, On hold level (OQ-119); checked in the service. */
  @Post(':id/approval-route/route-higher')
  @HttpCode(HttpStatus.OK)
  routeToHigherRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(RouteToHigherRoleRequest)) body: RouteToHigherRoleRequest,
    @Req() request: Request,
  ): Promise<BoqRevisionResponse> {
    return this.boq.routeToHigherRole(id, body, actorIdOf(request), accessOf(request));
  }
}
