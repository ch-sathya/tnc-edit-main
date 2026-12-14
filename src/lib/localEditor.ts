import { loader } from '@monaco-editor/react';
import { version } from 'monaco-editor/package.json';

// Load the editor and language workers from the same origin as the app.
const vs = import.meta.env.DEV
  ? '/node_modules/monaco-editor/min/vs'
  : `/monaco/${version}/vs`;
loader.config({ paths: { vs: new URL(vs, window.location.origin).href } });

export { default } from '@monaco-editor/react';
export type { OnMount } from '@monaco-editor/react';
