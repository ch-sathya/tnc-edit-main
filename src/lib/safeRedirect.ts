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
    if (
      url.origin !== INTERNAL_ORIGIN ||
      url.pathname === '/auth' ||
      url.pathname === '/setup-username'
    ) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
};