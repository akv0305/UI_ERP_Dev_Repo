import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/errors/api-error';

export function invalidBoqStatus(message: string): ApiError {
  return new ApiError(HttpStatus.CONFLICT, 'INVALID_STATUS', message);
}

export function openBoqRevisionExists(): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'BOQ_OPEN_REVISION',
    'This project already has a BoQ revision that is not approved yet',
  );
}

export function invalidWbsNode(): ApiError {
  return new ApiError(
    HttpStatus.BAD_REQUEST,
    'INVALID_WBS_NODE',
    'Choose an active WBS element of this project that has no active child elements',
  );
}

export function invalidBoqItem(): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_ITEM', 'Choose an approved, active item');
}

export function invalidBoqLines(message: string): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_LINES', message);
}

export function duplicateBoqLine(): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'DUPLICATE_BOQ_LINE',
    'This item is already on this WBS element in this revision',
  );
}

export function emptyBoq(): ApiError {
  return new ApiError(HttpStatus.CONFLICT, 'BOQ_EMPTY', 'Add at least one line before submitting');
}

export const NO_BOQ_WORKFLOW_MESSAGE =
  'No approval matrix is set up for the material BoQ. Ask the administrator.';

/** Same code as purchase orders (OQ-115). */
export function noBoqApprovalWorkflow(): ApiError {
  return new ApiError(HttpStatus.CONFLICT, 'NO_APPROVAL_WORKFLOW', NO_BOQ_WORKFLOW_MESSAGE);
}

export function notYourBoqStep(): ApiError {
  return new ApiError(
    HttpStatus.CONFLICT,
    'NOT_YOUR_STEP',
    'This BoQ is not waiting for your approval.',
  );
}
