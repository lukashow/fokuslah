import { Logger, Module } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { ApiConfigModule } from '../../config/env.module';
import { DatabaseModule } from '../database/database.module';
import { RedisModule } from '../redis/redis.module';
import { AI_PROVIDER, type AiProvider } from './ai-provider';
import { AiSdkProvider } from './ai-sdk.provider';
import { MockProvider } from './mock.provider';
import { QuotaRepository } from './quota.repository';
import { QuotaService } from './quota.service';
import { ScreenAiService } from './screen-ai.service';

export function createScreenProvider(env: ApiEnv, clock: Clock): AiProvider {
  if (env.AI_PROVIDER === 'mock' && env.NODE_ENV !== 'production') {
    if (env.NODE_ENV !== 'test')
      new Logger('AiModule').warn(
        'AI_PROVIDER=mock is active. Check for an exported AI_PROVIDER before .env or the AI features will use fixtures.',
      );
    return new MockProvider();
  }
  if (
    env.AI_PROVIDER === 'ilmu' &&
    env.ILMU_API_KEY &&
    env.AI_MODEL_SCREEN &&
    env.AI_PROVIDER_RETENTION_VERIFIED
  ) {
    return new AiSdkProvider(
      {
        provider: 'ilmu',
        apiKey: env.ILMU_API_KEY,
        model: env.AI_MODEL_SCREEN,
        textModel: env.AI_MODEL_TEXT,
        timeoutMs: env.AI_TIMEOUT_MS,
        baseURL: env.ILMU_API_BASE_URL,
      },
      clock,
    );
  }
  if (
    env.AI_PROVIDER === 'anthropic' &&
    env.ANTHROPIC_BASE_URL &&
    env.ANTHROPIC_API_KEY &&
    env.AI_MODEL_SCREEN &&
    env.AI_PROVIDER_RETENTION_VERIFIED
  ) {
    return new AiSdkProvider(
      {
        provider: 'anthropic',
        apiKey: env.ANTHROPIC_API_KEY,
        model: env.AI_MODEL_SCREEN,
        textModel: env.AI_MODEL_TEXT,
        timeoutMs: env.AI_TIMEOUT_MS,
        baseURL: env.ANTHROPIC_BASE_URL,
      },
      clock,
    );
  }
  if (
    env.AI_PROVIDER === 'openai' &&
    env.OPENAI_API_KEY &&
    env.AI_MODEL_SCREEN &&
    env.AI_PROVIDER_RETENTION_VERIFIED
  ) {
    return new AiSdkProvider(
      {
        provider: 'openai',
        apiKey: env.OPENAI_API_KEY,
        model: env.AI_MODEL_SCREEN,
        textModel: env.AI_MODEL_TEXT,
        timeoutMs: env.AI_TIMEOUT_MS,
      },
      clock,
    );
  }
  // No active provider: do not send data or silently classify through a mock.
  return {
    classifyScreen: async () => {
      throw new AppException('AI_PROVIDER_UNAVAILABLE');
    },
    generateJson: async () => {
      throw new AppException('AI_PROVIDER_UNAVAILABLE');
    },
  };
}

@Module({
  imports: [ApiConfigModule, DatabaseModule, RedisModule],
  providers: [
    Clock,
    QuotaRepository,
    QuotaService,
    ScreenAiService,
    { provide: AI_PROVIDER, inject: [API_ENV, Clock], useFactory: createScreenProvider },
  ],
  exports: [ScreenAiService, AI_PROVIDER, QuotaRepository],
})
export class AiModule {}
