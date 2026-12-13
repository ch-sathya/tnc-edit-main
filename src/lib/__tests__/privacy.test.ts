import { afterEach, expect, it, vi } from 'vitest';
import { readSearches, saveSearches } from '../searchHistory';
import { parseChat } from '../../../supabase/functions/ai-chat/input';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});

it('isolates recent searches by account, clears the old shared key and caps history', () => {
  localStorage.setItem('recentSearches', '["old"]');
  saveSearches(['a','b','c','d','e','f'], 'alice');
  expect(readSearches('alice')).toHaveLength(5);
  expect(readSearches('bob')).toEqual([]);
  expect(readSearches()).toEqual([]);
  expect(localStorage.getItem('recentSearches')).toBeNull();
  saveSearches([], 'alice');
  expect(readSearches('alice')).toEqual([]);
});

it('handles disabled or corrupt device storage', () => {
  sessionStorage.setItem('tnc:search:guest', '{');
  expect(readSearches()).toEqual([]);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error(); });
  expect(() => saveSearches(['test'])).not.toThrow();
});

const message = { role: 'user', content: 'hello' };
it('keeps only the allowed chat fields', () => {
  const result = parseChat({ messages: [{ ...message, extra: true }] });
  expect(result?.messages).toEqual([message]);
  expect(result?.prompt).toBe('hello');
});
it.each([
  null, {}, { messages: [] }, { messages: Array(33).fill(message) },
  { messages: [message], model: 'unknown' }, { messages: [message], sessionId: 'invalid' },
  { messages: [{ role: 'system', content: 'test' }, message] },
  { messages: [{ ...message, content: 'x'.repeat(24001) }] },
  { messages: [{ role: 'assistant', content: 'test' }] },
])('rejects invalid chat input %#', value => expect(parseChat(value)).toBeNull());
