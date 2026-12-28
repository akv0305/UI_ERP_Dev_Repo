'use client';

import { BudgetResponse, WbsLeafOptionsResponse, type BudgetFigures } from '@uie/contracts';
import { useEffect, useRef, useState } from 'react';
import { terminology } from '@/config/terminology';
import { apiRead, apiRequest } from '@/lib/api/client';
import { buildQueryString } from '@/lib/list-params';

const BUDGET_DEBOUNCE_MS = 300;

/** The WBS leaf list of the chosen project, from `<base>/wbs-options`. */
export function useWbsOptions(
  base: string,
  projectId: string,
  onLoaded: (options: WbsLeafOptionsResponse | null) => void,
): WbsLeafOptionsResponse | null {
  const [options, setOptions] = useState<WbsLeafOptionsResponse | null>(null);
  const onLoadedRef = useRef(onLoaded);

  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  useEffect(() => {
    let active = true;

    setOptions(null);
    onLoadedRef.current(null);

    if (projectId === '') {
      return;
    }

    void apiRead(
      `${base}/wbs-options?${buildQueryString({ projectId })}`,
      WbsLeafOptionsResponse,
    ).then((result) => {
      if (active && result.ok) {
        setOptions(result.data);
        onLoadedRef.current(result.data);
      }
    });

    return () => {
      active = false;
    };
  }, [base, projectId]);

  return options;
}

/** BoQ figures for the element + item pairs on the form, from `<base>/budget`. */
export function useBudget(
  base: string,
  projectId: string,
  lines: readonly { wbsNodeId: string | null; itemId: string }[],
  excludeId: string | undefined,
): BudgetFigures[] {
  const [items, setItems] = useState<BudgetFigures[]>([]);
  const pairs = lines.flatMap((line) =>
    line.wbsNodeId === null || line.itemId === '' ? [] : [`${line.wbsNodeId}:${line.itemId}`],
  );
  // A string, so typing a quantity does not ask again.
  const key = [...new Set(pairs)].sort().join(',');

  useEffect(() => {
    if (projectId === '' || key === '') {
      setItems([]);
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      const body = {
        projectId,
        excludeId,
        lines: key.split(',').map((pair) => {
          const [wbsNodeId, itemId] = pair.split(':');

          return { wbsNodeId, itemId };
        }),
      };

      void apiRequest<unknown>('POST', `${base}/budget`, body).then((result) => {
        const parsed = result.ok ? BudgetResponse.safeParse(result.data) : null;

        if (active) {
          setItems(parsed?.success === true ? parsed.data.items : []);
        }
      });
    }, BUDGET_DEBOUNCE_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [base, projectId, key, excludeId]);

  return items;
}

/** Message for the first line without an element when one is required (W-6); the API checks too. */
export function wbsMissingLine(
  options: WbsLeafOptionsResponse | null,
  lines: readonly { wbsNodeId: string }[],
): string | null {
  if (options?.required !== true) {
    return null;
  }

  const index = lines.findIndex((line) => line.wbsNodeId === '');
  const t = terminology.lineWbs;

  return index === -1 ? null : `${t.linePrefix} ${index + 1}: ${t.required}`;
}
