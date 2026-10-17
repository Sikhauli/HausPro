import { useCallback } from 'react';
import { queue } from '../lib/queue';
import { useNetwork } from '../providers/NetworkProvider';

function isRetryable(error) {
  if (error?.retryable === true) return true;
  const status = Number(error?.status ?? error?.statusCode ?? 0);
  return !status || [408, 425, 429, 500, 502, 503, 504].includes(status);
}

export function useMutationQueue() {
  const { online } = useNetwork();

  return useCallback(async ({ scope, execute, optimistic, rollback, payload, ownerId }) => {
    if (optimistic) await optimistic(payload);

    const enqueue = async () => {
      if (!ownerId) {
        throw new Error('Sign in again before saving this action for later.');
      }
      await queue.add({ scope, payload, ownerId });
      return { queued: true };
    };

    if (!online) {
      try {
        return await enqueue();
      } catch (error) {
        if (rollback) await rollback(payload);
        throw error;
      }
    }

    try {
      return await execute(payload);
    } catch (error) {
      if (isRetryable(error)) {
        try {
          return await enqueue();
        } catch (queueError) {
          if (rollback) await rollback(payload);
          throw queueError;
        }
      }
      if (rollback) await rollback(payload);
      throw error;
    }
  }, [online]);
}
