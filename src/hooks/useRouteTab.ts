import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Restore valid tabs on refresh and browser history changes. */
export function useRouteTab(tabs: readonly [string, ...string[]]) {
  const location = useLocation();
  const navigate = useNavigate();
  const pending = useRef<string | null>(null);
  const params = new URLSearchParams(location.search);
  const requested = params.get('tab');
  const value = requested && tabs.includes(requested) ? requested : tabs[0];

  const onValueChange = (next: string) => {
    if (!tabs.includes(next) || next === value) return;
    // A pointer click can activate both pointer and focus handlers before React commits.
    if (pending.current === next) return;
    pending.current = next;
    requestAnimationFrame(() => { pending.current = null; });
    params.set('tab', next);
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash },
      { state: location.state });
  };
  return { value, onValueChange };
}
