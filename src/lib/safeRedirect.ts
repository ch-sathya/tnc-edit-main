const INTERNAL_ORIGIN = 'https://the-night-club.invalid';

export const safeRedirectPath = (
  destination: string | null | undefined,
  fallback = '/portfolio',
): string => {
  if (
    !destination ||
    !destination.startsWith('/') ||
    destination.startsWith('//') ||
    destination.includes('\\')
  ) {
    return fallback;
  }

  try {
    const url = new URL(destination, INTERNAL_ORIGIN);
    const route = decodeURIComponent(url.pathname).toLowerCase().replace(/\/+$/, "");
    if (
      url.origin !== INTERNAL_ORIGIN ||
      route === '/auth' ||
      route === '/setup-username'
    ) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
};

export const signInPath = (destination: string) =>
  '/auth?redirect=' + encodeURIComponent(safeRedirectPath(destination));
