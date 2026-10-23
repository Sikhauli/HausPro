import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs an async fn on mount + exposes refresh.
 * Ignores stale responses if the caller unmounts.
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
    };
  }, []);

  const run = useCallback(
    async (mode) => {
      const requestId = ++requestSequence.current;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const result = await fn();
        if (alive.current && requestId === requestSequence.current) setData(result);
      } catch (e) {
        if (alive.current && requestId === requestSequence.current) {
          setError(e?.userMessage || e?.message || 'Something went wrong.');
        }
      } finally {
        if (alive.current && requestId === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps
  );

  useEffect(() => {
    run('load');
  }, [run]);

  const refresh = useCallback(() => run('refresh'), [run]);
  const reload = useCallback(() => run('load'), [run]);

  return {
    data,
    loading,
    refreshing,
    error,
    refresh,
    reload,
    setData,
  };
}