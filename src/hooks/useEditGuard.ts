import { useBlocker } from 'react-router-dom';
import { useCallback } from 'react';

export function useEditGuard(dirty: boolean) {
  useBlocker(useCallback(({ currentLocation, nextLocation }) => {
    if (!dirty || currentLocation.pathname === nextLocation.pathname) return false;
    return !window.confirm('Your changes have not finished saving. Leave anyway and risk losing edits?');
  }, [dirty]));
}
