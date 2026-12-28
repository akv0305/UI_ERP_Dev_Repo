import { HttpStatus } from '@nestjs/common';
import { BOQ_IMPORT_MAX_ROWS } from '@uie/contracts';
import { ApiError } from '../../common/errors/api-error';

export function importHeaderNotFound(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'IMPORT_HEADER_NOT_FOUND',
    'No sheet has a header row with WBS Code, Item Code and Quantity columns in its first 10 rows',
  );
}

export function importNoRows(): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, 'IMPORT_NO_ROWS', 'The sheet has no BoQ rows');
}

export function importTooManyRows(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'IMPORT_TOO_MANY_ROWS',
    `The file has more than ${BOQ_IMPORT_MAX_ROWS} BoQ rows. Split it into smaller files`,
  );
}
