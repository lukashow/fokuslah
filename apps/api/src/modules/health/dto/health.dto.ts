import { HealthSchema } from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class HealthDto extends createZodDto(HealthSchema) {}
