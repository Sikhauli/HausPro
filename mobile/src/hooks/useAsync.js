import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs an async function on mount and exposes stable refresh/reload actions.
 * Only the latest request may update state. This prevents overlapping refreshes
 * from showing stale data or incorrectly clearing the loading indicator.
 */
export function useAsync(fn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const requestSequence = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      requestSequence.current += 1;
    };
  }, []);

  const run = useCallback(
    async (mode = 'load') => {
      const requestId = ++requestSequence.current;

      if (mode === 'refresh') {
        setRefreshing(true);
      } else {
        setLoading(true);
        setRefreshing(false);
      }
      setError('');

      try {
        const result = await fn();
        if (alive.current && requestId === requestSequence.current) {
          setData(result);
        }
        return result;
      } catch (e) {
        if (alive.current && requestId === requestSequence.current) {
          setError(e?.userMessage || e?.message || 'Something went wrong.');
        }
        return null;
      } finally {
        if (alive.current && requestId === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    // Callers intentionally provide dependencies for the async function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps
  );

  useEffect(() => {
    void run('load');
  }, [run]);

  const refresh = useCallback(() => run('refresh'), [run]);
  const reload = useCallback(() => run('load'), [run]);

  return { data, loading, refreshing, error, refresh, reload, setData };
}
