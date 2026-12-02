import { DataExportSchema, IdParamSchema, RequestDeletionSchema } from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class RequestDeletionDto extends createZodDto(RequestDeletionSchema) {}
export class DataExportDto extends createZodDto(DataExportSchema) {}
export class DataExportIdParamDto extends createZodDto(IdParamSchema) {}
