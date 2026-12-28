import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/errors/api-error';
import { duplicateCode, isUniqueViolation } from '../masters/master-helpers';

export function invalidWbsParent(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'INVALID_WBS_PARENT',
    'The parent must be a WBS element of the same template or project',
  );
}

export function wbsMaxLevel(maxLevel: number): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'WBS_MAX_LEVEL',
    `A WBS can have at most ${maxLevel} levels`,
  );
}

export function wbsNotEmpty(): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'WBS_NOT_EMPTY',
    'This project already has WBS elements, so a template cannot be copied',
  );
}

export function wbsInUse(): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'WBS_IN_USE',
    'This WBS element has BoQ lines, so it cannot be deactivated or given child elements',
  );
}

export function wbsUsedByDocuments(): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'WBS_IN_USE',
    'This WBS element is on indent or purchase order lines that are not cancelled, so it cannot be deactivated',
  );
}

/** A concurrent insert can still hit a unique index; on wbs_nodes the only one is the code. */
export async function guardWbsCode<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw isUniqueViolation(error) ? duplicateCode() : error;
  }
}
