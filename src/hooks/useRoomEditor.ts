import { useState } from 'react';
import { z } from 'zod';
const key = 'tnc:editor:v1';
const options = z.object({
  font: z.number().int().min(12).max(24).nullable(),
  indent: z.union([z.literal(2), z.literal(4), z.literal(8)]),
  wrap: z.boolean(),
  lineNumbers: z.boolean(),
  minimap: z.boolean(),
  sticky: z.boolean(),
  paste: z.boolean(),
});
const defaults: z.infer<typeof options> = {
  font: null,
  indent: 2,
  wrap: true,
  lineNumbers: true,
  minimap: true,
  sticky: true,
  paste: true,
};
export function useRoomEditor() {
  const [settings, set] = useState(() => {
    try {
      return options.parse(JSON.parse(localStorage.getItem(key) ?? 'null'));
    } catch {
      return defaults;
    }
  });
  const [saved, setSaved] = useState(true);
  function update(patch: Partial<typeof settings>) {
    const next = options.parse({ ...settings, ...patch });
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }
  return { settings, update, saved, reset: () => update(defaults) };
}
