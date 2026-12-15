export const postLink = (group: string, post: string) =>
  '/community?group=' + group + '&post=' + post;
export const libraryModes = ['Saved', 'History', 'Hidden'] as const;
export type LibraryMode = (typeof libraryModes)[number];
export const isLibrary = (mode: string): mode is LibraryMode =>
  libraryModes.some((value) => value === mode);
export function parseItem(url: string) {
  const news = /^\/news\/([a-zA-Z0-9_-]{1,80})$/.exec(url);
  if (news) return { url, id: news[1], group: null };
  const post =
    /^\/community\?group=([a-zA-Z0-9_-]{1,80})&post=([a-zA-Z0-9_-]{1,80})$/.exec(
      url,
    );
  return post ? { url, id: post[2], group: post[1] } : null;
}
export function remember(previous: string[], url: string) {
  return parseItem(url)
    ? [url, ...previous.filter((v) => v !== url)].slice(0, 100)
    : previous;
}
