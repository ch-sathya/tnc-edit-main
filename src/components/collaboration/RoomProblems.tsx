import type * as Monaco from 'monaco-editor';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

export function RoomProblems({
  markers,
  file,
  close,
  go,
}: {
  markers: Monaco.editor.IMarker[];
  file: string;
  close: () => void;
  go: (marker: Monaco.editor.IMarker) => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="bg-[#181819] text-white border-zinc-700 max-w-xl grid-cols-[minmax(0,1fr)]"
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Problems</DialogTitle>
          <DialogDescription className="truncate text-zinc-400">
            {file} · Active file
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[55dvh] overflow-y-auto">
          {!markers.length && (
            <p className="text-sm text-zinc-300">
              No problems reported. Diagnostics depend on language support.
            </p>
          )}
          {markers.map((marker, i) => (
            <button
              key={i}
              className="block w-full border-t border-zinc-700 p-3 text-left text-sm hover:bg-zinc-800 focus-visible:ring-inset focus-visible:ring-2"
              onClick={() => go(marker)}
            >
              <span
                className={
                  marker.severity === 8 ? 'text-red-300' : 'text-amber-200'
                }
              >
                {marker.severity === 8 ? 'Error' : 'Warning'}
              </span>
              <span className="ml-2 font-mono text-xs text-zinc-400">
                Ln {marker.startLineNumber}, Col {marker.startColumn} ·{' '}
                {marker.source || marker.owner}
              </span>
              <span className="block mt-1 break-words whitespace-pre-wrap">
                {marker.message}
              </span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
