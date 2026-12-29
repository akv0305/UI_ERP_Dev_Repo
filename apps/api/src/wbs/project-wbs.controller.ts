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
  Req,
} from '@nestjs/common';
import {
  CopyWbsTemplateRequest,
  CreateWbsNodeRequest,
  UpdateWbsNodeRequest,
  type WbsNodeResponse,
  type WbsProgressResponse,
  type WbsTreeResponse,
} from '@uie/contracts';
import type { Request } from 'express';
import { accessOf, actorIdOf } from '../auth/actor-id';
import { RequirePermissions } from '../auth/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { WbsNodesService } from './wbs-nodes.service';
import { WbsProgressService } from './wbs-progress.service';

/** The WBS of one project; the service checks the permission against that project. */
@Controller('projects/:projectId/wbs')
export class ProjectWbsController {
  constructor(
    private readonly nodes: WbsNodesService,
    private readonly progressView: WbsProgressService,
  ) {}

  @Get('progress')
  @RequirePermissions('planning.wbs.view')
  progress(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Req() request: Request,
  ): Promise<WbsProgressResponse> {
    return this.progressView.progress(projectId, accessOf(request));
  }

  @Get()
  @RequirePermissions('planning.wbs.view')
  tree(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Req() request: Request,
  ): Promise<WbsTreeResponse> {
    return this.nodes.tree({ projectId }, accessOf(request));
  }

  @Post('copy-template')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbs.manage', 'planning.wbsTemplates.view')
  copyTemplate(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body(new ZodValidationPipe(CopyWbsTemplateRequest)) body: CopyWbsTemplateRequest,
    @Req() request: Request,
  ): Promise<WbsTreeResponse> {
    return this.nodes.copyTemplate(
      projectId,
      body.templateId,
      actorIdOf(request),
      accessOf(request),
    );
  }

  @Post('nodes')
  @RequirePermissions('planning.wbs.manage')
  addNode(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body(new ZodValidationPipe(CreateWbsNodeRequest)) body: CreateWbsNodeRequest,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.add({ projectId }, body, actorIdOf(request), accessOf(request));
  }

  @Patch('nodes/:nodeId')
  @RequirePermissions('planning.wbs.manage')
  updateNode(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('nodeId', new ParseUUIDPipe()) nodeId: string,
    @Body(new ZodValidationPipe(UpdateWbsNodeRequest)) body: UpdateWbsNodeRequest,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.update({ projectId }, nodeId, body, actorIdOf(request), accessOf(request));
  }

  @Post('nodes/:nodeId/deactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbs.manage')
  deactivateNode(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('nodeId', new ParseUUIDPipe()) nodeId: string,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.deactivate({ projectId }, nodeId, actorIdOf(request), accessOf(request));
  }

  @Post('nodes/:nodeId/reactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbs.manage')
  reactivateNode(
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('nodeId', new ParseUUIDPipe()) nodeId: string,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.reactivate({ projectId }, nodeId, actorIdOf(request), accessOf(request));
  }
}
