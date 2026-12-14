// y-monaco needs only these runtime exports. Bind them to the same editor
// instance supplied by @monaco-editor/react before creating a MonacoBinding.
import type * as Monaco from 'monaco-editor';

export let Range: typeof Monaco.Range;
export let Selection: typeof Monaco.Selection;
export let SelectionDirection: typeof Monaco.SelectionDirection;

export function bindMonacoRuntime(api: typeof Monaco) {
  Range = api.Range;
  Selection = api.Selection;
  SelectionDirection = api.SelectionDirection;
}
