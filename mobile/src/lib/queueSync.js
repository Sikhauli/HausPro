import { API } from './api';
import { queue } from './queue';

let syncPromise = null;

function isRetryable(error) {
  if (error?.retryable === true) return true;
  const status = Number(error?.status ?? error?.statusCode ?? 0);
  return !status || [408, 425, 429, 500, 502, 503, 504].includes(status);
}

/**
 * Replays only explicitly supported, account-owned operations.
 * A singleton promise prevents overlapping NetInfo/AppState triggers from
 * sending the same queued action concurrently.
 */
export function syncPendingQueue(ownerId, { retryFailed = false, shouldContinue = () => true } = {}) {
  if (!ownerId) return Promise.resolve({ processed: 0, remaining: 0 });
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    let processed = 0;
    const items = await queue.list();

    for (const item of items) {
      if (!shouldContinue()) break;

      // Legacy queue entries without an owner are deliberately not replayed:
      // their original account cannot be proven after an app upgrade.
      if (!item.ownerId) {
        await queue.update(item.id, {
          status: 'failed',
          lastError: 'This action was saved before account-safe sync was available. Review it and discard it if it is no longer needed.',
        });
        continue;
      }
      if (item.ownerId !== ownerId || (item.status === 'failed' && !retryFailed)) continue;

      if (item.scope !== 'job.create') {
        await queue.update(item.id, {
          status: 'failed',
          lastError: 'This action type is not supported for automatic sync.',
        });
        continue;
      }

      try {
        if (!shouldContinue()) break;
        const payload = {
          ...item.payload,
          clientGeneratedUuid: item.payload?.clientGeneratedUuid || item.id,
        };
        await API.jobs.create(payload);
        await queue.remove(item.id);
        processed += 1;
      } catch (error) {
        const attempts = Number(item.attempts || 0) + 1;
        const retryable = isRetryable(error);
        await queue.update(item.id, {
          attempts,
          status: retryable ? 'pending' : 'failed',
          lastAttemptAt: new Date().toISOString(),
          lastError: error?.userMessage || error?.message || 'Could not sync this action.',
        });

        // Preserve order: stop on a transient outage rather than hammering the
        // API with every queued request while the service is unavailable.
        if (retryable) break;
      }
    }

    const remaining = (await queue.list()).filter((item) => item.ownerId === ownerId).length;
    return { processed, remaining };
  })().finally(() => {
    syncPromise = null;
  });

  return syncPromise;
}
