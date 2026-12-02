/**
 * Registry keys that user data may store (ADR 0019 §2). A `pnpm` unit test
 * asserts every name exists in `packages/ui/src/icons/registry.ts`.
 */
export const HABIT_ICON_NAMES = [
  'check',
  'flame',
  'target',
  'coffee',
  'music',
  'eye',
  'clock',
  'calendar',
  'home',
  'folder',
  'list-check',
  'sparkles',
  'droplet',
] as const;

export type HabitIconName = (typeof HABIT_ICON_NAMES)[number];
