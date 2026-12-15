import { workspaceMatches } from '@/lib/workspaceMatches';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

type FileEntry = {
  id: string;
  name: string;
  path: string;
  content: string;
  isFolder?: boolean;
};
type Result = { id: string; title: string; detail: string; run: () => void };
export type SearchMode = 'Files' | 'Search' | 'Commands';
export default function WorkspaceSearch<T extends FileEntry>({
  files,
  mode,
  switchMode,
  close,
  open,
  commands,
}: {
  files: T[];
  mode: SearchMode;
  switchMode: (mode: SearchMode) => void;
  close: () => void;
  open: (file: T, line?: number, column?: number) => void;
  commands: Record<string, () => void>;
}) {
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [term, setTerm] = useState('');
  const [index, setIndex] = useState(0);
  const query = term.toLowerCase().trim();
  const results: Result[] = [];
  if (mode === 'Commands') {
    for (const [title, run] of Object.entries(commands)) {
      if (title.toLowerCase().includes(query))
        results.push({ id: title, title, detail: 'Command', run });
    }
  } else {
    for (const file of files) {
      if (file.isFolder) continue;
      if (mode === 'Files') {
        if ((file.path + ' ' + file.name).toLowerCase().includes(query))
          results.push({
            id: file.id,
            title: file.name,
            detail: file.path,
            run: () => open(file),
          });
      } else if (query) {
        for (const hit of workspaceMatches(
          file.content,
          term.trim(),
          matchCase,
          wholeWord,
          100 - results.length,
        )) {
          results.push({
            id: file.id + ':' + hit.line + ':' + hit.column,
            title: hit.text,
            detail: file.path + ':' + hit.line,
            run: () => open(file, hit.line, hit.column),
          });
        }
      }
      if (results.length >= 100) break;
    }
  }
  function select(result: Result) {
    close();
    result.run();
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        className="max-w-xl grid-cols-[minmax(0,1fr)] max-h-[90dvh] overflow-auto bg-[#181819] text-white border-zinc-700"
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {mode === 'Files'
              ? 'Quick Open'
              : mode === 'Commands'
                ? 'Command palette'
                : 'Search workspace'}
          </DialogTitle>
        </DialogHeader>
        <div className="flex gap-3 text-sm">
          {(['Files', 'Search', 'Commands'] as const).map((m) => (
            <button
              key={m}
              aria-pressed={m === mode}
              className="aria-pressed:underline"
              onClick={() => switchMode(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <Input
          className="bg-zinc-800 border-zinc-700 text-white"
          aria-label={mode}
          autoFocus
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setIndex(0);
          }}
          placeholder={
            mode === 'Files'
              ? 'Search files...'
              : mode === 'Search'
                ? 'Find text across files…'
                : 'Type a command…'
          }
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[index]) {
              e.preventDefault();
              select(results[index]);
            }
            if (['ArrowUp', 'ArrowDown'].includes(e.key) && results.length) {
              e.preventDefault();
              const next =
                (index + (e.key === 'ArrowUp' ? -1 : 1) + results.length) %
                results.length;
              setIndex(next);
              document
                .getElementById('workspace-result-' + next)
                ?.scrollIntoView({ block: 'nearest' });
            }
          }}
        />
        {mode === 'Search' && (
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <button
              aria-pressed={matchCase}
              className="border border-zinc-600 rounded p-2 aria-pressed:bg-zinc-700"
              onClick={() => {
                setMatchCase(!matchCase);
                setIndex(0);
              }}
            >
              Match case
            </button>
            <button
              aria-pressed={wholeWord}
              className="border border-zinc-600 rounded p-2 aria-pressed:bg-zinc-700"
              onClick={() => {
                setWholeWord(!wholeWord);
                setIndex(0);
              }}
            >
              Whole word
            </button>
            <span role="status" className="text-zinc-300">
              {results.length === 100
                ? 'First 100 matches'
                : results.length === 1
                  ? '1 match'
                  : results.length + ' matches'}
            </span>
          </div>
        )}
        <div className="max-h-72 overflow-auto min-w-0">
          {results.map((result, n) => (
            <button
              key={result.id}
              id={'workspace-result-' + n}
              className={
                'block text-left w-full rounded p-2 hover:bg-zinc-700 ' +
                (index === n ? 'bg-zinc-700' : '')
              }
              onClick={() => select(result)}
            >
              <span className="block truncate text-sm font-mono">
                {result.title}
              </span>
              <span className="block truncate text-xs text-zinc-300">
                {result.detail}
              </span>
            </button>
          ))}
          {!results.length && (
            <p className="text-sm text-zinc-400">
              {!query && mode === 'Search'
                ? 'Enter text to search all files.'
                : 'No results'}
            </p>
          )}
          {results.length === 100 && <p>Showing the first 100 results.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
