import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  EMPLOYEE_IMPORT_MAX_FILE_BYTES,
  EMPLOYEE_IMPORT_MAX_ROWS,
  EmployeeImportCheckRequest,
  EmployeeImportCommitRequest,
  EmployeeImportPreviewFields,
  type EmployeeImportCheckResponse,
  type EmployeeImportCommitResponse,
  type EmployeeImportPreviewResponse,
} from '@uie/contracts';
import type { Request } from 'express';
import { accessOf, actorIdOf } from '../../auth/actor-id';
import { RequirePermissions } from '../../auth/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { importFileInvalid, importFileRequired } from '../../items/import/item-import-errors';
import { readWorkbook } from '../../items/import/xlsx-reader';
import { EmployeeImportService } from './employee-import.service';

/** The parts of the uploaded file we use (kept in memory only; nothing is stored, PD-042). */
interface UploadedXlsx {
  originalname: string;
  size: number;
  buffer: Buffer;
}

/** Access is hr.employees.manage on the chosen company, checked by the service (OQ-161). */
@Controller('employees/import')
export class EmployeeImportController {
  constructor(private readonly imports: EmployeeImportService) {}

  /** POST /api/employees/import: imports the checked grid; red rows are skipped. */
  @Post()
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('hr.employees.manage')
  commit(
    @Body(new ZodValidationPipe(EmployeeImportCommitRequest)) body: EmployeeImportCommitRequest,
    @Req() request: Request,
  ): Promise<EmployeeImportCommitResponse> {
    return this.imports.commit(body, actorIdOf(request), accessOf(request));
  }

  /** Multipart: `file` (.xlsx) plus the text fields companyId and createUsers ("true" / "false"). */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('hr.employees.manage')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: EMPLOYEE_IMPORT_MAX_FILE_BYTES, files: 1 } }),
  )
  preview(
    @UploadedFile() file: UploadedXlsx | undefined,
    @Body(new ZodValidationPipe(EmployeeImportPreviewFields)) fields: EmployeeImportPreviewFields,
    @Req() request: Request,
  ): Promise<EmployeeImportPreviewResponse> {
    if (file === undefined || file.size === 0) {
      throw importFileRequired();
    }

    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw importFileInvalid();
    }

    return this.imports.preview(fields, accessOf(request), () =>
      readWorkbook(file.buffer, EMPLOYEE_IMPORT_MAX_ROWS, { dateCells: true }),
    );
  }

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('hr.employees.manage')
  check(
    @Body(new ZodValidationPipe(EmployeeImportCheckRequest)) body: EmployeeImportCheckRequest,
    @Req() request: Request,
  ): Promise<EmployeeImportCheckResponse> {
    return this.imports.check(body, accessOf(request));
  }
}
