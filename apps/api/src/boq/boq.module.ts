import { Module } from '@nestjs/common';
import { BoqApprovalsService } from './boq-approvals.service';
import {
  BoqLookupsController,
  BoqRevisionsController,
  ProjectBoqController,
} from './boq.controller';
import { BoqService } from './boq.service';
import { BoqImportController } from './import/boq-import.controller';
import { BoqImportService } from './import/boq-import.service';

@Module({
  controllers: [
    BoqImportController,
    BoqLookupsController,
    ProjectBoqController,
    BoqRevisionsController,
  ],
  providers: [BoqService, BoqApprovalsService, BoqImportService],
})
export class BoqModule {}
