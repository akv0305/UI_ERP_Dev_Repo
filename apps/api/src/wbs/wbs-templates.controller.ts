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
  CreateWbsNodeRequest,
  CreateWbsTemplateRequest,
  UpdateWbsNodeRequest,
  UpdateWbsTemplateRequest,
  WbsTemplateListQuery,
  type PagedWbsTemplatesResponse,
  type WbsNodeResponse,
  type WbsTemplateResponse,
  type WbsTreeResponse,
} from '@uie/contracts';
import type { Request } from 'express';
import { accessOf, actorIdOf } from '../auth/actor-id';
import { RequirePermissions } from '../auth/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { WbsNodesService } from './wbs-nodes.service';
import { WbsTemplatesService } from './wbs-templates.service';

/** The shared template library and the elements of each template. */
@Controller('wbs-templates')
export class WbsTemplatesController {
  constructor(
    private readonly templates: WbsTemplatesService,
    private readonly nodes: WbsNodesService,
  ) {}

  @Get()
  @RequirePermissions('planning.wbsTemplates.view')
  list(
    @Query(new ZodValidationPipe(WbsTemplateListQuery)) query: WbsTemplateListQuery,
    @Req() request: Request,
  ): Promise<PagedWbsTemplatesResponse> {
    return this.templates.list(query, accessOf(request));
  }

  @Get(':id')
  @RequirePermissions('planning.wbsTemplates.view')
  get(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<WbsTemplateResponse> {
    return this.templates.get(id, accessOf(request));
  }

  @Post()
  @RequirePermissions('planning.wbsTemplates.manage')
  create(
    @Body(new ZodValidationPipe(CreateWbsTemplateRequest)) body: CreateWbsTemplateRequest,
    @Req() request: Request,
  ): Promise<WbsTemplateResponse> {
    return this.templates.create(body, actorIdOf(request), accessOf(request));
  }

  @Patch(':id')
  @RequirePermissions('planning.wbsTemplates.manage')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdateWbsTemplateRequest)) body: UpdateWbsTemplateRequest,
    @Req() request: Request,
  ): Promise<WbsTemplateResponse> {
    return this.templates.update(id, body, actorIdOf(request), accessOf(request));
  }

  @Post(':id/deactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbsTemplates.manage')
  deactivate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<WbsTemplateResponse> {
    return this.templates.deactivate(id, actorIdOf(request), accessOf(request));
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbsTemplates.manage')
  reactivate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<WbsTemplateResponse> {
    return this.templates.reactivate(id, actorIdOf(request), accessOf(request));
  }

  @Get(':id/nodes')
  @RequirePermissions('planning.wbsTemplates.view')
  tree(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() request: Request,
  ): Promise<WbsTreeResponse> {
    return this.nodes.tree({ templateId: id }, accessOf(request));
  }

  @Post(':id/nodes')
  @RequirePermissions('planning.wbsTemplates.manage')
  addNode(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(CreateWbsNodeRequest)) body: CreateWbsNodeRequest,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.add({ templateId: id }, body, actorIdOf(request), accessOf(request));
  }

  @Patch(':id/nodes/:nodeId')
  @RequirePermissions('planning.wbsTemplates.manage')
  updateNode(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('nodeId', new ParseUUIDPipe()) nodeId: string,
    @Body(new ZodValidationPipe(UpdateWbsNodeRequest)) body: UpdateWbsNodeRequest,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.update(
      { templateId: id },
      nodeId,
      body,
      actorIdOf(request),
      accessOf(request),
    );
  }

  @Post(':id/nodes/:nodeId/deactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbsTemplates.manage')
  deactivateNode(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('nodeId', new ParseUUIDPipe()) nodeId: string,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.deactivate({ templateId: id }, nodeId, actorIdOf(request), accessOf(request));
  }

  @Post(':id/nodes/:nodeId/reactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.wbsTemplates.manage')
  reactivateNode(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('nodeId', new ParseUUIDPipe()) nodeId: string,
    @Req() request: Request,
  ): Promise<WbsNodeResponse> {
    return this.nodes.reactivate({ templateId: id }, nodeId, actorIdOf(request), accessOf(request));
  }
}
