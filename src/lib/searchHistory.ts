// Never import the previous browser-wide history into another user's session.
function key(userId?: string) {
  return 'tnc:search:' + (userId ?? 'guest');
}

export function readSearches(userId?: string): string[] {
  try {
    localStorage.removeItem('recentSearches');
  } catch { /* Storage can be disabled. */ }
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key(userId)) ?? '[]');
    return Array.isArray(value) ? value.filter(item => typeof item === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function saveSearches(items: string[], userId?: string) {
  try {
    if (items.length) sessionStorage.setItem(key(userId), JSON.stringify(items.slice(0, 5)));
    else sessionStorage.removeItem(key(userId));
  } catch { /* Keep selection and navigation usable without storage. */ }
}
