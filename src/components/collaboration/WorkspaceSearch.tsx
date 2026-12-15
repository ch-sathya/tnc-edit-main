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
  switchMode:(mode:SearchMode)=>void;
  close: () => void;
  open: (file: T, line?: number, column?: number) => void;
  commands: Record<string, () => void>;
}) {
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
        const lines = file.content.split('\n');
        for (let n = 0; n < lines.length && results.length < 100; n++) {
          const column = lines[n].toLowerCase().indexOf(query);
          if (column >= 0)
            results.push({
              id: file.id + ':' + n,
              title: lines[n].slice(Math.max(0, column - 32), column + 80),
              detail: file.path + ':' + (n + 1),
              run: () => open(file, n + 1, column + 1),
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
        className="max-w-xl bg-[#181819] text-white border-zinc-700"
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
        <div className="flex gap-3 text-sm">{(['Files','Search','Commands'] as const).map(m=><button key={m} aria-pressed={m===mode} className="aria-pressed:underline" onClick={()=>switchMode(m)}>{m}</button>)}</div>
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
