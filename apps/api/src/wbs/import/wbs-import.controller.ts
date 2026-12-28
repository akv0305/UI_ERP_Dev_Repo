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
  WBS_IMPORT_MAX_FILE_BYTES,
  WBS_IMPORT_MAX_ROWS,
  WbsImportCheckRequest,
  WbsImportPreviewFields,
  type WbsImportCheckResponse,
  type WbsImportCommitResponse,
  type WbsImportPreviewResponse,
} from '@uie/contracts';
import type { Request } from 'express';
import { accessOf, actorIdOf } from '../../auth/actor-id';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { importFileInvalid, importFileRequired } from '../../items/import/item-import-errors';
import { readWorkbook } from '../../items/import/xlsx-reader';
import { WbsImportService } from './wbs-import.service';

/** The parts of the uploaded file we use (kept in memory only; nothing is stored, PD-042). */
interface UploadedXlsx {
  originalname: string;
  size: number;
  buffer: Buffer;
}

/**
 * The permission depends on the target (planning.wbs.manage on the project, or
 * planning.wbsTemplates.manage), so there is no route permission: the service checks it.
 */
@Controller('wbs/import')
export class WbsImportController {
  constructor(private readonly imports: WbsImportService) {}

  /** POST /api/wbs/import: imports the checked grid; red rows are skipped. */
  @Post()
  @HttpCode(HttpStatus.OK)
  commit(
    @Body(new ZodValidationPipe(WbsImportCheckRequest)) body: WbsImportCheckRequest,
    @Req() request: Request,
  ): Promise<WbsImportCommitResponse> {
    return this.imports.commit(body, actorIdOf(request), accessOf(request));
  }

  /** Multipart: `file` (.xlsx) plus one text field, templateId or projectId. */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: WBS_IMPORT_MAX_FILE_BYTES, files: 1 } }),
  )
  preview(
    @UploadedFile() file: UploadedXlsx | undefined,
    @Body(new ZodValidationPipe(WbsImportPreviewFields)) fields: WbsImportPreviewFields,
    @Req() request: Request,
  ): Promise<WbsImportPreviewResponse> {
    if (file === undefined || file.size === 0) {
      throw importFileRequired();
    }

    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw importFileInvalid();
    }

    return this.imports.preview(fields, accessOf(request), () =>
      readWorkbook(file.buffer, WBS_IMPORT_MAX_ROWS),
    );
  }

  @Post('check')
  @HttpCode(HttpStatus.OK)
  check(
    @Body(new ZodValidationPipe(WbsImportCheckRequest)) body: WbsImportCheckRequest,
    @Req() request: Request,
  ): Promise<WbsImportCheckResponse> {
    return this.imports.check(body, accessOf(request));
  }
}
