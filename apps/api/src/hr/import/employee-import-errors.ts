import { HttpStatus } from '@nestjs/common';
import { EMPLOYEE_IMPORT_MAX_ROWS } from '@uie/contracts';
import { ApiError } from '../../common/errors/api-error';

export function importHeaderNotFound(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'IMPORT_HEADER_NOT_FOUND',
    'No sheet has a header row with EMP CODE and Name of the Employee columns in its first 10 rows',
  );
}

export function importNoRows(): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, 'IMPORT_NO_ROWS', 'The sheet has no employee rows');
}

export function importTooManyRows(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'IMPORT_TOO_MANY_ROWS',
    `The file has more than ${EMPLOYEE_IMPORT_MAX_ROWS} employee rows. Split it into smaller files`,
  );
}

/** Same body shape as the validation pipe, so the screen shows it against the password field (PD-029). */
export function temporaryPasswordInvalid(issues: readonly object[]): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_ERROR',
    'Request validation failed',
    issues.map((issue) => ({ ...issue, path: ['temporaryPassword'] })),
  );
}
