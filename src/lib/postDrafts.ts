export type Draft = {
  id: string;
  title: string;
  content: string;
  flairId: string;
  mode: 'Post' | 'Poll' | 'Schedule';
  choices: string[];
  days: number;
  when: string;
};
export const blankDraft = (): Draft => ({
  id: '',
  title: '',
  content: '',
  flairId: '',
  mode: 'Post',
  choices: ['', ''],
  days: 3,
  when: '',
});
export function readDrafts(raw: string | null): Draft[] {
  const value = JSON.parse(raw || '[]');
  return (Array.isArray(value) ? value : [value])
    .filter(
      (d) => typeof d?.title === 'string' && typeof d.content === 'string',
    )
    .map((d) => ({
      ...blankDraft(),
      ...d,
      id: typeof d.id === 'string' && d.id ? d.id : 'legacy',
      choices:
        Array.isArray(d.choices) &&
        d.choices.length >= 2 &&
        d.choices.length <= 6 &&
        d.choices.every((v: unknown) => typeof v === 'string')
          ? d.choices
          : ['', ''],
      mode: ['Poll', 'Schedule'].includes(d.mode) ? d.mode : 'Post',
    }));
}
export function pollError(choices: string[]) {
  const names = choices.map((c) => c.trim().toLowerCase().replace(/\s+/g, ' '));
  if (
    names.length < 2 ||
    names.length > 6 ||
    names.some((c) => !c || c.length > 80)
  )
    return 'Enter 2–6 options, up to 80 characters each.';
  if (new Set(names).size !== names.length)
    return 'Each option must be different.';
}
export function validSchedule(when: string, now = Date.now()) {
  const wait = Date.parse(when) - now;
  return wait > 0 && wait <= 90 * 86400000;
}
