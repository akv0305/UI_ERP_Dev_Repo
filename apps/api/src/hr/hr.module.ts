import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PurchaseOrderApprovalsModule } from '../purchase-order-approvals/purchase-order-approvals.module';
import { DesignationsController } from './designations.controller';
import { DesignationsService } from './designations.service';
import { EmployeeImportController } from './import/employee-import.controller';
import { EmployeeImportService } from './import/employee-import.service';
import { EmployeeUsersController } from './employee-users.controller';
import { EmployeeUsersService } from './employee-users.service';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';

@Module({
  imports: [AuthModule, PurchaseOrderApprovalsModule],
  controllers: [
    // EmployeeImportController first, so /employees/import/... is never read as /employees/:id/...
    EmployeeImportController,
    DesignationsController,
    EmployeesController,
    EmployeeUsersController,
  ],
  providers: [DesignationsService, EmployeesService, EmployeeUsersService, EmployeeImportService],
  exports: [DesignationsService, EmployeesService],
})
export class HrModule {}
