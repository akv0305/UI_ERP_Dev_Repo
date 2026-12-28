import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccessModule } from './access/access.module';
import { ApprovalWorkflowsModule } from './approval-workflows/approval-workflows.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BoqModule } from './boq/boq.module';
import { CompaniesModule } from './companies/companies.module';
import { ComparisonsModule } from './comparisons/comparisons.module';
import { EnquiriesModule } from './enquiries/enquiries.module';
import { validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { HrModule } from './hr/hr.module';
import { IndentsModule } from './indents/indents.module';
import { ItemsModule } from './items/items.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { QuotationsModule } from './quotations/quotations.module';
import { ProjectsModule } from './projects/projects.module';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module';
import { RolesModule } from './roles/roles.module';
import { SitesModule } from './sites/sites.module';
import { StatesModule } from './states/states.module';
import { UsersModule } from './users/users.module';
import { VendorsModule } from './vendors/vendors.module';
import { WbsModule } from './wbs/wbs.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env.local', '.env'],
      validate: validateEnv,
    }),
    PrismaModule,
    AccessModule,
    AuditModule,
    AuthModule,
    HealthModule,
    UsersModule,
    RolesModule,
    StatesModule,
    CompaniesModule,
    ProjectsModule,
    SitesModule,
    ItemsModule,
    VendorsModule,
    HrModule,
    IndentsModule,
    EnquiriesModule,
    QuotationsModule,
    ComparisonsModule,
    PurchaseOrdersModule,
    ApprovalWorkflowsModule,
    NotificationsModule,
    WbsModule,
    BoqModule,
  ],
})
export class AppModule {}
