import { SCREEN_MAX_BYTES } from '@fokuslah/shared';
import { z } from 'zod';
import { ScreenClassificationSchema } from '../ai';
import { isoDateTime } from '../common/iso-datetime';

/** Text parts only. No browsing data is accepted before M7's trusted context binding. */
export const ScreenCheckUploadSchema = z.strictObject({
  sessionId: z.string().trim().pipe(z.uuid()),
  // Accept both UTC `Z` and explicit offsets; the server normalizes via `new Date`.
  capturedAt: z.iso.datetime({ offset: true }),
});

/** OpenAPI multipart contract. The API streams the file through a bounded, memory-only parser. */
export const ScreenCheckMultipartSchema = ScreenCheckUploadSchema.extend({
  image: z.file().mime('image/jpeg').max(SCREEN_MAX_BYTES),
});

const count = z.int().nonnegative();
const resultFields = ScreenClassificationSchema.pick({
  relevance: true,
  category: true,
  confidence: true,
});
export const ScreenCheckResultSchema = resultFields.extend({
  id: z.uuid(),
  checkedAt: isoDateTime(),
  quota: z.strictObject({ used: count, limit: count }),
});
export const ScreenCheckHistoryItemSchema = ScreenClassificationSchema.extend({
  id: z.uuid(),
  sessionId: z.uuid(),
  checkedAt: isoDateTime(),
  latencyMs: count,
  provider: z.string(),
  model: z.string(),
});
export const ScreenCheckHistorySchema = z.array(ScreenCheckHistoryItemSchema);
export const ScreenMonitoringStatusSchema = z.strictObject({
  usedToday: count,
  limit: count,
  resetsAt: isoDateTime(),
});
export type ScreenCheckResult = z.output<typeof ScreenCheckResultSchema>;
export type ScreenCheckHistoryItem = z.output<typeof ScreenCheckHistoryItemSchema>;
export type ScreenMonitoringStatus = z.output<typeof ScreenMonitoringStatusSchema>;
