import { createZodDto } from 'nestjs-zod';
import {
  ClaimPairingCodeSchema,
  CreatePairingCodeSchema,
  PairingCodeResultSchema,
} from '@fokuslah/schemas';

export class CreatePairingCodeDto extends createZodDto(CreatePairingCodeSchema) {}
export class ClaimPairingCodeDto extends createZodDto(ClaimPairingCodeSchema) {}
export class PairingCodeResultDto extends createZodDto(PairingCodeResultSchema) {}
