// Hook to manually control loading bar for data fetches
let globalSetLoading: ((loading: boolean) => void) | null = null;

export const useLoadingBar = () => {
  return {
    start: () => globalSetLoading?.(true),
    complete: () => globalSetLoading?.(false),
  };
};

export function registerLoadingBar(setLoading: typeof globalSetLoading) {
  globalSetLoading = setLoading;
  return () => {
    if (globalSetLoading === setLoading) globalSetLoading = null;
  };
}
