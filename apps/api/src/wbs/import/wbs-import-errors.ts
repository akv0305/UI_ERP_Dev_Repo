import { HttpStatus } from '@nestjs/common';
import { WBS_IMPORT_MAX_ROWS } from '@uie/contracts';
import { ApiError } from '../../common/errors/api-error';

export function importHeaderNotFound(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'IMPORT_HEADER_NOT_FOUND',
    'No sheet has a header row with ERP WBS Code, Parent WBS Code and Element Name columns in its first 10 rows',
  );
}

export function importNoRows(): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, 'IMPORT_NO_ROWS', 'The sheet has no WBS rows');
}

export function importTooManyRows(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'IMPORT_TOO_MANY_ROWS',
    `The file has more than ${WBS_IMPORT_MAX_ROWS} WBS rows. Split it into smaller files`,
  );
}
