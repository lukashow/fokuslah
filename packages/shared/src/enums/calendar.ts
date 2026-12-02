export const FIXED_BLOCK_CATEGORIES = [
  'CLASS',
  'SLEEP',
  'WORK',
  'MEAL',
  'COMMUTE',
  'OTHER',
] as const;
export type FixedBlockCategory = (typeof FIXED_BLOCK_CATEGORIES)[number];

export const FLEXIBLE_BLOCK_CATEGORIES = [
  'ENTERTAINMENT',
  'EXERCISE',
  'SOCIAL',
  'REST',
  'HOBBY',
  'OTHER',
] as const;
export type FlexibleBlockCategory = (typeof FLEXIBLE_BLOCK_CATEGORIES)[number];

export const TASK_BLOCK_STATUSES = ['PLANNED', 'DONE', 'MISSED', 'CANCELLED'] as const;
export type TaskBlockStatus = (typeof TASK_BLOCK_STATUSES)[number];

export const TASK_BLOCK_SOURCES = ['USER', 'AUTO'] as const;
export type TaskBlockSource = (typeof TASK_BLOCK_SOURCES)[number];

export const FLEXIBLE_PLACEMENT_SOURCES = ['USER', 'AUTO'] as const;
export type FlexiblePlacementSource = (typeof FLEXIBLE_PLACEMENT_SOURCES)[number];

export const CALENDAR_UPDATE_REASONS = [
  'INPUT_CHANGED',
  'PLACEMENT',
  'REBALANCE',
  'STATUS',
] as const;
export type CalendarUpdateReason = (typeof CALENDAR_UPDATE_REASONS)[number];
