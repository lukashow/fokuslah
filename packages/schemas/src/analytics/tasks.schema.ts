import { z } from 'zod';

export const AnalyticsTaskItemSchema = z.object({
  taskId: z.uuid(),
  title: z.string().max(200),
  focusSeconds: z.int().nonnegative(),
  productiveSeconds: z.int().nonnegative(),
  estimatedMinutes: z.int().positive().nullable(),
});

export type AnalyticsTaskItem = z.infer<typeof AnalyticsTaskItemSchema>;

export const AnalyticsLargeTaskItemSchema = z.object({
  largeTaskId: z.uuid(),
  title: z.string().max(200),
  focusSeconds: z.int().nonnegative(),
  productiveSeconds: z.int().nonnegative(),
});

/** FR-ANL-10: per-task, per-large-task and estimate accuracy over a range. */
export const AnalyticsTasksSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  tasks: z.array(AnalyticsTaskItemSchema),
  /** Large-task grouping is populated once the planner model exists (P3). */
  largeTasks: z.array(AnalyticsLargeTaskItemSchema),
  topTasks: z.array(AnalyticsTaskItemSchema).max(10),
  estimateAccuracy: z.object({
    sampleSize: z.int().nonnegative(),
    medianRatio: z.number().nonnegative().nullable(),
  }),
});

export type AnalyticsTasks = z.infer<typeof AnalyticsTasksSchema>;
