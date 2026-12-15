import { z } from 'zod';
import type { Reading } from '@/hooks/useReading';
const list = z.array(z.string().trim().min(1).max(200)).max(500);
export const preferenceFile = z
  .object({
    version: z.literal(1),
    compact: z.boolean(),
    personalized: z.boolean(),
    sources: list,
    muted: list,
    interests: list,
    keywords: list,
  })
  .strict();
export function portablePreferences({
  compact,
  personalized,
  sources,
  muted,
  interests,
  keywords,
}: Reading) {
  return preferenceFile.parse({
    version: 1,
    compact,
    personalized,
    sources,
    muted,
    interests,
    keywords,
  });
}
export function readPreferences(value: unknown) {
  const { version, ...patch } = preferenceFile.parse(value);
  return patch;
}
