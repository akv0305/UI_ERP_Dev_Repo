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
  BOQ_IMPORT_MAX_FILE_BYTES,
  BOQ_IMPORT_MAX_ROWS,
  BoqImportCheckRequest,
  BoqImportPreviewFields,
  type BoqImportCheckResponse,
  type BoqImportCommitResponse,
  type BoqImportPreviewResponse,
} from '@uie/contracts';
import type { Request } from 'express';
import { accessOf, actorIdOf } from '../../auth/actor-id';
import { RequirePermissions } from '../../auth/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { importFileInvalid, importFileRequired } from '../../items/import/item-import-errors';
import { readWorkbook } from '../../items/import/xlsx-reader';
import { BoqImportService } from './boq-import.service';

/** The parts of the uploaded file we use (kept in memory only; nothing is stored, PD-042). */
interface UploadedXlsx {
  originalname: string;
  size: number;
  buffer: Buffer;
}

/** The service checks planning.boq.manage against the project of the request. */
@Controller('boq/import')
export class BoqImportController {
  constructor(private readonly imports: BoqImportService) {}

  /** POST /api/boq/import: imports the checked grid; red rows are skipped. */
  @Post()
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.boq.manage')
  commit(
    @Body(new ZodValidationPipe(BoqImportCheckRequest)) body: BoqImportCheckRequest,
    @Req() request: Request,
  ): Promise<BoqImportCommitResponse> {
    return this.imports.commit(body, actorIdOf(request), accessOf(request));
  }

  /** Multipart: `file` (.xlsx) plus the text field projectId. */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.boq.manage')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: BOQ_IMPORT_MAX_FILE_BYTES, files: 1 } }),
  )
  preview(
    @UploadedFile() file: UploadedXlsx | undefined,
    @Body(new ZodValidationPipe(BoqImportPreviewFields)) fields: BoqImportPreviewFields,
    @Req() request: Request,
  ): Promise<BoqImportPreviewResponse> {
    if (file === undefined || file.size === 0) {
      throw importFileRequired();
    }

    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw importFileInvalid();
    }

    return this.imports.preview(fields, accessOf(request), () =>
      readWorkbook(file.buffer, BOQ_IMPORT_MAX_ROWS),
    );
  }

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('planning.boq.manage')
  check(
    @Body(new ZodValidationPipe(BoqImportCheckRequest)) body: BoqImportCheckRequest,
    @Req() request: Request,
  ): Promise<BoqImportCheckResponse> {
    return this.imports.check(body, accessOf(request));
  }
}
