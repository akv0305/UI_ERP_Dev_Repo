import { terminology } from '@/config/terminology';
import { messageForApiError } from '@/lib/api/client';

/** WBS-specific message first, then the shared API error messages. */
export function wbsErrorMessage(code: string | undefined): string {
  const own = terminology.wbs.apiErrors as Record<string, string>;

  return (code !== undefined ? own[code] : undefined) ?? messageForApiError(code);
}
