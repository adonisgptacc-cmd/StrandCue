import { useEffect, useState } from 'react';

import { isGuidanceRunWithdrawn } from './protocol-execution-api';

/**
 * True once the server says this owner's plan is stale. A failed read leaves
 * the last answer for the same plan: the server still enforces the refusal.
 */
export function useContentWithdrawn(ownerId: string, recommendationRunId: string | null, refreshKey: unknown): boolean {
  const [stale, setStale] = useState<string | null>(null);
  const key = `${ownerId}:${recommendationRunId}`;
  useEffect(() => {
    if (recommendationRunId === null) return undefined;
    let cancelled = false;
    void Promise.resolve()
      .then(() => isGuidanceRunWithdrawn(recommendationRunId))
      .then(
        withdrawn => {
          if (!cancelled && withdrawn === true) setStale(key);
        },
        () => undefined,
      );
    return () => {
      cancelled = true;
    };
  }, [key, recommendationRunId, refreshKey]);
  return stale === key;
}
