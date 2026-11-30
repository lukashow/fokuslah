import { DATA_EXPORT_STATUSES } from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

/** `GET /users/me/exports` (FR-USR-11). */
export const DataExportSchema = z.object({
  id: z.uuid(),
  status: z.enum(DATA_EXPORT_STATUSES),
  createdAt: isoDateTime(),
  expiresAt: isoDateTime().nullable(),
});

export type DataExport = z.infer<typeof DataExportSchema>;
