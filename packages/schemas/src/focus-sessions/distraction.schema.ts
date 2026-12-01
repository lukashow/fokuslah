import {
  DISTRACTION_CATEGORIES,
  DISTRACTION_KINDS,
  DISTRACTION_SOURCES,
  PLATFORMS,
  VIOLATION_END_REASONS,
} from '@fokuslah/shared';
import { z } from 'zod';
import { SessionMetricsSnapshotSchema } from './storage.schema';

/**
 * `POST /focus-sessions/:id/distractions` (FR-SES-07, BR-GEN-02). Ids are
 * client-generated so a retry or late flush is an idempotent upsert.
 */
export const UpsertDistractionEventSchema = z
  .strictObject({
    id: z.uuid(),
    kind: z.enum(DISTRACTION_KINDS),
    source: z.enum(DISTRACTION_SOURCES),
    startedAt: z.iso.datetime({ offset: true }),
    endedAt: z.iso.datetime({ offset: true }).nullable().optional(),
    endReason: z.enum(VIOLATION_END_REASONS).nullable().optional(),
    category: z.enum(DISTRACTION_CATEGORIES).nullable().optional(),
    target: z.string().trim().max(255).nullable().optional(),
    platform: z.enum(PLATFORMS).nullable().optional(),
  })
  .superRefine((event, ctx) => {
    if (event.kind === 'INTERCEPT') {
      if (!event.endedAt) {
        ctx.addIssue({ code: 'custom', path: ['endedAt'], message: 'Intercepts have no duration' });
      } else if (event.endedAt !== event.startedAt) {
        ctx.addIssue({
          code: 'custom',
          path: ['endedAt'],
          message: 'An intercept ends at its start instant',
        });
      }
      return;
    }
    if (event.endedAt && Date.parse(event.endedAt) < Date.parse(event.startedAt)) {
      ctx.addIssue({
        code: 'custom',
        path: ['endedAt'],
        message: '`endedAt` precedes `startedAt`',
      });
    }
  });

export type UpsertDistractionEventInput = z.infer<typeof UpsertDistractionEventSchema>;

export const UpsertDistractionEventsSchema = z.strictObject({
  events: z.array(UpsertDistractionEventSchema).max(100),
  connectionId: z.string().min(1).max(128).optional(),
});

export type UpsertDistractionEventsInput = z.infer<typeof UpsertDistractionEventsSchema>;

/** Response of the batched upsert: metrics recomputed at request time. */
export const UpsertDistractionEventsResultSchema = z.object({
  accepted: z.int().nonnegative(),
  metrics: SessionMetricsSnapshotSchema,
});

export type UpsertDistractionEventsResult = z.infer<typeof UpsertDistractionEventsResultSchema>;
