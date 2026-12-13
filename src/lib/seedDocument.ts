import * as Y from 'yjs';

// Peers opening the same saved text simultaneously must import identical Yjs
// structs. Editing continues with each live document's random client ID.
export function seedDocument(doc: Y.Doc, content: string) {
  const snapshot = new Y.Doc();
  let hash = 2166136261;
  for (let i = 0; i < content.length; i++) {
    hash = Math.imul(hash ^ content.charCodeAt(i), 16777619);
  }
  snapshot.clientID = hash >>> 0;
  snapshot.getText('monaco').insert(0, content);
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(snapshot), 'seed');
  snapshot.destroy();
}
