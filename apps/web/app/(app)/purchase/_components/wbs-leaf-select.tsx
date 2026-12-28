'use client';

import type { WbsLeafOptionsResponse, WbsNodeSummary } from '@uie/contracts';
import { useEffect } from 'react';
import { terminology } from '@/config/terminology';
import { wbsText } from './wbs-line-text';

const t = terminology.lineWbs;
const SELECT_CLASS =
  'h-(--field-height) w-full min-w-48 rounded-md border border-input bg-surface px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export interface WbsLeafSelectProps {
  value: string;
  /** Null while no project is chosen or the list is loading. */
  options: WbsLeafOptionsResponse | null;
  /** The element saved on the line: kept listed even when it is no longer a leaf. */
  saved: WbsNodeSummary | null;
  onChange: (value: string) => void;
}

/** WBS leaf picker of one indent or direct purchase order line (W-6). */
export function WbsLeafSelect({ value, options, saved, onChange }: WbsLeafSelectProps) {
  const items = options?.items ?? [];
  const kept =
    value !== '' && saved?.id === value && !items.some((item) => item.id === value) ? saved : null;

  // A choice from another project (the header was changed) is cleared, not kept out of sight.
  const stale =
    options !== null &&
    value !== '' &&
    saved?.id !== value &&
    !options.items.some((item) => item.id === value);

  useEffect(() => {
    if (stale) {
      onChange('');
    }
  }, [stale, onChange]);

  return (
    <select
      aria-label={t.column}
      aria-required={options?.required === true}
      className={SELECT_CLASS}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{options?.required === true ? t.choose : t.none}</option>
      {kept === null ? null : <option value={kept.id}>{wbsText(kept)}</option>}
      {items.map((item) => (
        <option key={item.id} value={item.id}>
          {item.label}
        </option>
      ))}
    </select>
  );
}
