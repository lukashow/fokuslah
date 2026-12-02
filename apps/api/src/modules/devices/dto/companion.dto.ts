import {
  CompanionClaimResultSchema,
  CompanionOfferSchema,
  CreateCompanionOfferSchema,
  IdParamSchema,
} from '@fokuslah/schemas';
import { createZodDto } from 'nestjs-zod';

export class CreateCompanionOfferDto extends createZodDto(CreateCompanionOfferSchema) {}
export class CompanionOfferDto extends createZodDto(CompanionOfferSchema) {}
export class CompanionClaimResultDto extends createZodDto(CompanionClaimResultSchema) {}
export class CompanionOfferIdParamDto extends createZodDto(IdParamSchema) {}
