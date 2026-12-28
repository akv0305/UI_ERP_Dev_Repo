import { z } from 'zod';
import { ApprovalRoleSummary } from './approval-workflows';
import { IndentActorSummary, PositiveQuantitySchema } from './indents';
import { QUOTATION_RATE_PATTERN } from './quotations';
import { OptionalText, optional } from './validators';

export const BOQ_ERROR_CODES = [
  'INVALID_STATUS',
  'BOQ_OPEN_REVISION',
  'INVALID_WBS_NODE',
  'INVALID_ITEM',
  'INVALID_LINES',
  'DUPLICATE_BOQ_LINE',
  'BOQ_EMPTY',
  'NO_APPROVAL_WORKFLOW',
  'NO_APPROVER',
  'APPROVER_REQUIRED',
  'INVALID_APPROVER',
  'NOT_YOUR_STEP',
] as const;

export type BoqErrorCode = (typeof BOQ_ERROR_CODES)[number];

/** Same values as the Prisma enum BoqRevisionStatus. */
export const BOQ_REVISION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'SUPERSEDED',
] as const;

export const BoqRevisionStatus = z.enum(BOQ_REVISION_STATUSES);

export type BoqRevisionStatus = z.infer<typeof BoqRevisionStatus>;

/** Not yet approved: at most one per project. */
export const OPEN_BOQ_STATUSES: readonly BoqRevisionStatus[] = ['DRAFT', 'SUBMITTED', 'REJECTED'];

/** Lines may be added, changed and removed. */
export const EDITABLE_BOQ_STATUSES: readonly BoqRevisionStatus[] = ['DRAFT', 'REJECTED'];

/** Rate with up to 4 decimals; 0 is allowed. */
const BoqRate = z.coerce.string().trim().regex(QUOTATION_RATE_PATTERN);

// ---------- Requests ----------

const BoqLineFields = z.object({
  wbsNodeId: z.uuid(),
  itemId: z.uuid(),
  quantity: PositiveQuantitySchema,
  rate: BoqRate,
  remarks: OptionalText(500),
});

export const AddBoqLineRequest = BoqLineFields;

export type AddBoqLineRequest = z.infer<typeof AddBoqLineRequest>;

export const UpdateBoqLineRequest = BoqLineFields;

export type UpdateBoqLineRequest = z.infer<typeof UpdateBoqLineRequest>;

const bodyOrEmpty = (value: unknown): unknown => value ?? {};

export const CreateBoqDraftRequest = z.preprocess(
  bodyOrEmpty,
  z.object({ remarks: OptionalText(500) }),
);

export type CreateBoqDraftRequest = z.infer<typeof CreateBoqDraftRequest>;

export const SubmitBoqRequest = z.preprocess(
  bodyOrEmpty,
  z.object({ nextApproverId: optional(z.uuid()) }),
);

export type SubmitBoqRequest = z.infer<typeof SubmitBoqRequest>;

export const ApproveBoqRequest = z.preprocess(
  bodyOrEmpty,
  z.object({ remarks: OptionalText(500), nextApproverId: optional(z.uuid()) }),
);

export type ApproveBoqRequest = z.infer<typeof ApproveBoqRequest>;

export const RejectBoqRequest = z.object({ remarks: z.string().trim().min(1).max(500) });

export type RejectBoqRequest = z.infer<typeof RejectBoqRequest>;

// ---------- Responses ----------

export const BoqNodeSummary = z.object({ id: z.uuid(), code: z.string(), name: z.string() });

export type BoqNodeSummary = z.infer<typeof BoqNodeSummary>;

export const BoqLineResponse = z.object({
  id: z.uuid(),
  wbsNodeId: z.uuid(),
  /** Level 1 first, ending with the line's own element. */
  wbsPath: z.array(BoqNodeSummary),
  item: z.object({
    id: z.uuid(),
    code: z.string(),
    description: z.string(),
    size: z.string().nullable(),
    unitCode: z.string(),
    decimalPlaces: z.number().int(),
  }),
  quantity: z.string(),
  rate: z.string(),
  amount: z.string(),
  remarks: z.string().nullable(),
});

export type BoqLineResponse = z.infer<typeof BoqLineResponse>;

/**
 * Roll-up of one WBS element: `ownAmount` = its own lines, `amount` = its lines plus everything
 * below it. Only elements with an amount somewhere in their branch are listed, in tree order.
 */
export const BoqNodeTotal = z.object({
  wbsNodeId: z.uuid(),
  parentId: z.uuid().nullable(),
  code: z.string(),
  name: z.string(),
  level: z.number().int(),
  ownAmount: z.string(),
  amount: z.string(),
});

export type BoqNodeTotal = z.infer<typeof BoqNodeTotal>;

export const BoqRevisionResponse = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  revisionNo: z.number().int(),
  status: BoqRevisionStatus,
  /** Sum of the line amounts; also the value the approval levels are compared with. */
  subtotal: z.string(),
  remarks: z.string().nullable(),
  submittedAt: z.string().nullable(),
  submittedBy: IndentActorSummary.nullable(),
  approvedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lines: z.array(BoqLineResponse),
  nodeTotals: z.array(BoqNodeTotal),
});

export type BoqRevisionResponse = z.infer<typeof BoqRevisionResponse>;

/** The BoQ of a project now: the latest approved revision and the open one, each if any. */
export const ProjectBoqResponse = z.object({
  approved: BoqRevisionResponse.nullable(),
  open: BoqRevisionResponse.nullable(),
  /** The user may create and edit the BoQ of this project. */
  canManage: z.boolean(),
});

export type ProjectBoqResponse = z.infer<typeof ProjectBoqResponse>;

/** A BoQ revision in the "awaiting me" inbox. */
export const ApprovalInboxBoqItem = z.object({
  boq: z.object({
    id: z.uuid(),
    revisionNo: z.number().int(),
    projectId: z.uuid(),
    projectCode: z.string(),
    subtotal: z.string(),
    submittedAt: z.string().nullable(),
    submittedBy: IndentActorSummary.nullable(),
  }),
  levelNo: z.number().int(),
  role: ApprovalRoleSummary,
  routed: z.boolean(),
  status: z.enum(['PENDING', 'ON_HOLD']),
  assignedAt: z.string().nullable(),
});

export type ApprovalInboxBoqItem = z.infer<typeof ApprovalInboxBoqItem>;

/** The BoQ behind a notification. */
export const NotificationBoqSummary = z.object({
  id: z.uuid(),
  revisionNo: z.number().int(),
  projectId: z.uuid(),
  projectCode: z.string(),
});

export type NotificationBoqSummary = z.infer<typeof NotificationBoqSummary>;
