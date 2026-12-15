import { describe, expect, it } from 'vitest';
import {
  blankDraft,
  pollError,
  readDrafts,
  validSchedule,
} from '../postDrafts';

describe('Community composer', () => {
  it('keeps the previous tab draft when upgrading', () => {
    expect(readDrafts('{"title":"Topic","content":"Saved"}')).toEqual([
      { ...blankDraft(), id: 'legacy', title: 'Topic', content: 'Saved' },
    ]);
  });
  it('preserves polls and scheduled drafts independently', () => {
    const drafts = [
      { ...blankDraft(), id: 'a', mode: 'Poll', choices: ['A', 'B'] },
      { ...blankDraft(), id: 'b', mode: 'Schedule', when: '2030-12-31T20:00' },
    ];
    expect(readDrafts(JSON.stringify(drafts))).toEqual(drafts);
  });
  it('requires distinct options within bounds', () => {
    expect(pollError(['a', 'b'])).toBeUndefined();
    for (const choices of [
      ['a'],
      ['a', ' '],
      ['a b', ' A  B '],
      ['a', 'x'.repeat(81)],
      ['1', '2', '3', '4', '5', '6', '7'],
    ])
      expect(pollError(choices)).toBeTruthy();
  });
  it('accepts only future dates within ninety days', () => {
    const now = Date.parse('2030-01-01T00:00Z');
    expect(validSchedule('2030-01-02T12:30Z', now)).toBe(true);
    for (const when of ['', '2030-01-01T00:00Z', '2030-04-02T12:30Z'])
      expect(validSchedule(when, now)).toBe(false);
  });
});
