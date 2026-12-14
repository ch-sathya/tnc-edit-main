import { useCallback, useLayoutEffect, useRef } from 'react';

// Keep subscription callbacks current without resubscribing on every selection.
export function useLatestHandler<T extends unknown[], R>(handler: (...args: T) => R) {
  const current = useRef(handler);
  useLayoutEffect(() => { current.current = handler; }, [handler]);
  return useCallback((...args: T) => current.current(...args), []);
}
