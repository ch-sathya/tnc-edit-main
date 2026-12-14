/** Build a shareable URL that always resolves to the published site, avoiding login-gated preview hosts. */
export function buildShareUrl(path: string): string {
  const origin = import.meta.env.VITE_SITE_URL || (typeof window === "undefined" ? "" : window.location.origin);
  return origin.replace(/\/$/, "") + path;
}

/** The only public profile URL shape. Returns null until a username exists. */
export function buildProfilePath(username?: string | null): string | null {
  const normalized = username?.trim().replace(/^@+/, '').replace(/\/+$/, '');
  return normalized ? `/in/${encodeURIComponent(normalized)}/` : null;
}
