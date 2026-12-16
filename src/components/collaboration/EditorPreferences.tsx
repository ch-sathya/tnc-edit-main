import type { useRoomEditor } from '@/hooks/useRoomEditor';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

const toggles = [
  ['wrap', 'Wrap long lines'],
  ['lineNumbers', 'Line numbers'],
  ['minimap', 'Minimap on desktop'],
  ['sticky', 'Sticky scope headers'],
  ['paste', 'Format on paste'],
] as const;
const shortcuts = [
  ['Quick open', 'P'],
  ['Commands', 'Shift + P'],
  ['Search workspace', 'Shift + F'],
  ['Problems', 'Shift + M'],
  ['Save file', 'S'],
  ['Run current file', 'Enter'],
  ['Toggle explorer', 'B'],
  ['Terminal', '`'],
];

export function EditorPreferences({
  preferences,
  close,
}: {
  preferences: ReturnType<typeof useRoomEditor>;
  close: () => void;
}) {
  const { settings, update, saved, reset } = preferences;
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="bg-[#1e1e20] border-zinc-700 text-white max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editor preferences</DialogTitle>
          <DialogDescription className="text-zinc-400">
            {saved
              ? 'Applies to code rooms in this browser.'
              : 'Browser storage unavailable. Changes apply until you leave.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1 text-sm">
          <label className="flex justify-between items-center py-2">
            Font size
            <select
              className="rounded bg-zinc-800 p-2"
              value={settings.font ?? ''}
              onChange={(e) =>
                update({ font: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">Auto</option>
              {[12, 13, 14, 15, 16, 18, 20, 22, 24].map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </select>
          </label>
          <label className="flex justify-between items-center py-2">
            Indentation
            <select
              className="rounded bg-zinc-800 p-2"
              value={settings.indent}
              onChange={(e) =>
                update({ indent: Number(e.target.value) as 2 | 4 | 8 })
              }
            >
              {[2, 4, 8].map((n) => (
                <option key={n} value={n}>
                  {n} spaces
                </option>
              ))}
            </select>
          </label>
          {toggles.map(([field, label]) => (
            <label
              key={field}
              className="flex items-center justify-between border-t border-zinc-700 py-2.5"
            >
              {label}
              <Switch
                aria-label={label}
                checked={settings[field]}
                onCheckedChange={(v) => update({ [field]: v })}
              />
            </label>
          ))}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer">Keyboard shortcuts</summary>
          <dl className="mt-2 space-y-2">
            {shortcuts.map(([label, keys]) => (
              <div className="flex justify-between" key={label}>
                <dt>{label}</dt>
                <dd>
                  <kbd className="text-xs text-zinc-300">
                    {mod} + {keys}
                  </kbd>
                </dd>
              </div>
            ))}
          </dl>
        </details>
        <div className="flex justify-between">
          <Button variant="ghost" onClick={reset}>
            Reset defaults
          </Button>
          <Button onClick={close}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
