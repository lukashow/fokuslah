export const TASK_STATUSES = ['DRAFT', 'TODO', 'IN_PROGRESS', 'DONE'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Client-writable statuses; DRAFT belongs to the P3 planner acceptance flow only. */
export const TASK_CLIENT_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;
export type TaskClientStatus = (typeof TASK_CLIENT_STATUSES)[number];

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_SOURCES = ['USER', 'AI'] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const HABIT_FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY'] as const;
export type HabitFrequency = (typeof HABIT_FREQUENCIES)[number];

export const HABIT_SCHEDULE_MODES = ['TIME_OF_DAY', 'INTERVAL'] as const;
export type HabitScheduleMode = (typeof HABIT_SCHEDULE_MODES)[number];

export const MEDIA_KINDS = ['MUSIC', 'BACKGROUND_IMAGE', 'BACKGROUND_VIDEO'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Code-rendered ambience backdrops that are not catalog media assets. */
export const BACKGROUND_SCENES = ['NONE', 'CANYON', 'YOUTUBE', 'FIREPLACE'] as const;
export type BackgroundScene = (typeof BACKGROUND_SCENES)[number];

export const MEDIA_SOURCES = ['STATIC', 'YOUTUBE', 'STREAM'] as const;
export type MediaSource = (typeof MEDIA_SOURCES)[number];
