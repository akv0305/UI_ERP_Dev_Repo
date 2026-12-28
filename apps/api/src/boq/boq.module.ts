import { Module } from '@nestjs/common';
import { BoqApprovalsService } from './boq-approvals.service';
import { BoqRevisionsController, ProjectBoqController } from './boq.controller';
import { BoqService } from './boq.service';

@Module({
  controllers: [ProjectBoqController, BoqRevisionsController],
  providers: [BoqService, BoqApprovalsService],
})
export class BoqModule {}
