import { createZodDto } from 'nestjs-zod';
import {
  AndroidAppRuleListSchema,
  AndroidAppRuleSchema,
  EnforcementSettingsSchema,
  UpdateEnforcementSettingsSchema,
  WebAllowlistEntrySchema,
  CreateWebAllowlistEntrySchema,
  FromPresetSchema,
  IdParamSchema,
  EnforcementStateSchema,
  TemporaryUnlockSchema,
  EmergencyUnlockSchema,
  RecordInterceptsSchema,
  InterceptsAcceptedSchema,
  EnforcementAckSchema,
  ReplaceAndroidAppRulesSchema,
} from '@fokuslah/schemas';

export class EnforcementSettingsDto extends createZodDto(EnforcementSettingsSchema) {}
export class UpdateEnforcementSettingsDto extends createZodDto(UpdateEnforcementSettingsSchema) {}
export class WebAllowlistEntryDto extends createZodDto(WebAllowlistEntrySchema) {}
export class CreateWebAllowlistEntryDto extends createZodDto(CreateWebAllowlistEntrySchema) {}
export class AllowlistPresetDto extends createZodDto(FromPresetSchema) {}
export class AllowlistIdDto extends createZodDto(IdParamSchema) {}
export class BrowserEnforcementStateDto extends createZodDto(EnforcementStateSchema) {}
export class TemporaryUnlockDto extends createZodDto(TemporaryUnlockSchema) {}
export class EmergencyUnlockDto extends createZodDto(EmergencyUnlockSchema) {}
export class EnforcementInterceptsDto extends createZodDto(RecordInterceptsSchema) {}
export class InterceptsAcceptedDto extends createZodDto(InterceptsAcceptedSchema) {}
export class EnforcementAckDto extends createZodDto(EnforcementAckSchema) {}
export class AndroidAppRuleDto extends createZodDto(AndroidAppRuleSchema) {}
export class AndroidAppRuleListDto extends createZodDto(AndroidAppRuleListSchema) {}
export class ReplaceAndroidAppRulesDto extends createZodDto(ReplaceAndroidAppRulesSchema) {}
