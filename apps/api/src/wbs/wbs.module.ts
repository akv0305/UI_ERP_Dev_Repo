import { Module } from '@nestjs/common';
import { WbsImportController } from './import/wbs-import.controller';
import { WbsImportService } from './import/wbs-import.service';
import { ProjectWbsController } from './project-wbs.controller';
import { WbsNodesService } from './wbs-nodes.service';
import { WbsProgressService } from './wbs-progress.service';
import { WbsProjectsController } from './wbs-projects.controller';
import { WbsTemplatesController } from './wbs-templates.controller';
import { WbsTemplatesService } from './wbs-templates.service';

@Module({
  controllers: [
    WbsImportController,
    WbsProjectsController,
    WbsTemplatesController,
    ProjectWbsController,
  ],
  providers: [WbsTemplatesService, WbsNodesService, WbsImportService, WbsProgressService],
  exports: [WbsNodesService],
})
export class WbsModule {}
