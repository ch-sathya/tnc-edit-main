import { useIsFetching } from '@tanstack/react-query';

// Background refreshes keep their content visible and don't interrupt navigation.
export function TopLoadingBar() {
  const pending = useIsFetching({
    predicate: (q) => q.state.status === 'pending',
  });
  return pending > 0 ? (
    <div className="tnc-progress" aria-hidden="true" />
  ) : null;
}
