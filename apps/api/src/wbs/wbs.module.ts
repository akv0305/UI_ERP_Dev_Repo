import { Module } from '@nestjs/common';
import { ProjectWbsController } from './project-wbs.controller';
import { WbsNodesService } from './wbs-nodes.service';
import { WbsTemplatesController } from './wbs-templates.controller';
import { WbsTemplatesService } from './wbs-templates.service';

@Module({
  controllers: [WbsTemplatesController, ProjectWbsController],
  providers: [WbsTemplatesService, WbsNodesService],
  exports: [WbsNodesService],
})
export class WbsModule {}
