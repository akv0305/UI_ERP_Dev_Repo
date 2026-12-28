import { Controller, Get, Req } from '@nestjs/common';
import type { WbsProjectOptionsResponse } from '@uie/contracts';
import type { Request } from 'express';
import { accessOf } from '../auth/actor-id';
import { RequirePermissions } from '../auth/auth.decorators';
import { WbsNodesService } from './wbs-nodes.service';

/** Projects the Project WBS screen can offer; needs no Masters permission. */
@Controller('wbs/projects')
export class WbsProjectsController {
  constructor(private readonly nodes: WbsNodesService) {}

  @Get()
  @RequirePermissions('planning.wbs.view')
  options(@Req() request: Request): Promise<WbsProjectOptionsResponse> {
    return this.nodes.projectOptions(accessOf(request));
  }
}
