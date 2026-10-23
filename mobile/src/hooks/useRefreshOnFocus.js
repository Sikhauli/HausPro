import { useCallback, useRef } from 'react';
import { useFocusEffect } from 'expo-router';

/**
 * Refresh a tab's data whenever it becomes active again, without duplicating
 * the initial request already performed by useAsync.
 */
export function useRefreshOnFocus(refresh) {
  const hasFocused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!hasFocused.current) {
        hasFocused.current = true;
        return undefined;
      }
      refresh();
      return undefined;
    }, [refresh]),
  );
}
