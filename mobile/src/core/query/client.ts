import { QueryClient } from '@tanstack/react-query';

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 15 * 60_000,
      refetchOnReconnect: true,
      refetchOnWindowFocus: false,
      retry: (failureCount, error: any) => {
        const status = Number(error?.statusCode ?? error?.status ?? 0);
        return failureCount < 3 && (!status || RETRYABLE.has(status));
      },
      retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 8_000),
    },
    mutations: {
      retry: 0,
    },
  },
});
