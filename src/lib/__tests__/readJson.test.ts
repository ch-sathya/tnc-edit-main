// @vitest-environment node
import { expect, it } from 'vitest';
import { readJson } from '../../../supabase/functions/_shared/readJson';

const parse = (body: string, limit = 1024, type = 'application/json') =>
  readJson(new Request('https://example.invalid', {
    method: 'POST', body, headers: { 'content-type': type },
  }), limit);

it('accepts JSON with a charset and counts actual UTF-8 bytes', async () => {
  expect(await parse('"é"', 4, 'application/json; charset=utf-8')).toEqual({ status: 200, value: 'é' });
  expect((await parse('"é"', 3)).status).toBe(413);
});

it('returns generic errors for malformed JSON and unsupported media', async () => {
  expect(await parse('unparseable')).toEqual({ status: 400, error: 'Invalid JSON' });
  expect((await parse('{}', 8, 'text/plain')).status).toBe(415);
});
