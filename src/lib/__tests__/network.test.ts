import { expect, it } from 'vitest';
import { suggestMembers } from '../network';
import { lobstersRows } from '../../../supabase/functions/fetch-news/lobsters';

it('ranks shared skills once, excluding private, self, pending and connected profiles', () => {
  const members = ['me', 'pending', 'connected', 'private', 'other', 'peer'].map(user_id => ({
    user_id, username: user_id, display_name: null, headline: null, location: 'Paris',
    avatar_url: null, is_public: user_id !== 'private', skills: user_id === 'other' ? [] : ['Rust', 'rust'],
  }));
  const result = suggestMembers(members, [' RUST '], new Set(['me', 'pending', 'connected']), 'paris');
  expect(result.map(r => r.person.user_id)).toEqual(['peer', 'other']);
  expect(result[0].shared).toEqual(['rust']);
});

it('normalizes Lobsters links and self posts without importing malformed entries', () => {
  const post = {title: 'Release', tags: ['rust'], created_at: '2026-03-01T10:00:00Z', comments_url: 'https://lobste.rs/s/test'};
  const rows = lobstersRows([post, {...post, url: 'https://example.org'}, null,
    {...post, created_at: 'invalid'}, {...post, url: 'javascript:void(0)'}], text => text.includes('rust') ? 'development' : 'tech');
  expect(rows.map(r => r.source_url)).toEqual([post.comments_url, 'https://example.org']);
  expect(rows[0]).toMatchObject({category:'development', source:'Lobsters', published:true});
});
