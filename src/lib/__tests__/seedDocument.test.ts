import * as Y from 'yjs';
import { expect, it } from 'vitest';
import { seedDocument } from '../seedDocument';

it('merges edits from two peers without duplicating their starting text', () => {
  const a = new Y.Doc();
  const b = new Y.Doc();
  seedDocument(a, 'hello');
  seedDocument(b, 'hello');
  a.getText('monaco').insert(5, '!');
  b.getText('monaco').insert(0, 'say ');
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  for (const doc of [a, b]) {
    expect(doc.getText('monaco').toString()).toBe('say hello!');
    doc.destroy();
  }
});
