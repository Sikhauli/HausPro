import {useCallback} from 'react';
import {queue} from '../lib/queue';
import {useNetwork} from '../providers/NetworkProvider';

export function useMutationQueue() {
  const {online} = useNetwork();

  return useCallback(async ({scope, execute, optimistic, rollback, payload}) => {
    if (optimistic) await optimistic(payload);
    if (!online) {
      await queue.add({scope, payload});
      return {queued: true};
    }
    try {
      return await execute(payload);
    } catch (error) {
      if (error?.retryable) {
        await queue.add({scope, payload});
        return {queued: true};
      }
      if (rollback) await rollback(payload);
      throw error;
    }
  }, [online]);
}
