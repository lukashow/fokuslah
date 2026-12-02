import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { ENFORCEMENT_ACK_HANDLER } from '../../infrastructure/realtime/enforcement-ack.handler';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import { EnforcementAckRepository } from './enforcement-ack.repository';
import { EnforcementAckService } from './enforcement-ack.service';
import { EnforcementInterceptsService } from './enforcement-intercepts.service';
import { EnforcementOverridesService } from './enforcement-overrides.service';
import { EnforcementPolicyService } from './enforcement-policy.service';
import { EnforcementStateModule } from './enforcement-state.module';
import { EnforcementWritesRepository } from './enforcement-writes.repository';
import { EnforcementController } from './enforcement.controller';
import { WebAllowlistController } from './web-allowlist.controller';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule, EnforcementStateModule],
  controllers: [EnforcementController, WebAllowlistController],
  providers: [
    BrowserEnforcementGuard,
    EnforcementWritesRepository,
    EnforcementPolicyService,
    EnforcementOverridesService,
    EnforcementInterceptsService,
    EnforcementAckRepository,
    EnforcementAckService,
    { provide: ENFORCEMENT_ACK_HANDLER, useExisting: EnforcementAckService },
  ],
})
export class EnforcementModule {}
