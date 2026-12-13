import { expect, it } from 'vitest';
import { acceptsPassword } from '../passwordPolicy';

it.each(['', 'Short1', 'onlylower123', 'ONLYUPPER123', 'WithoutDigits'])(
  'rejects a new password missing a requirement %#',
  value => expect(acceptsPassword(value)).toBe(false),
);

it('accepts a new password meeting all requirements', () => {
  expect(acceptsPassword('Long passphrase 123')).toBe(true);
});
