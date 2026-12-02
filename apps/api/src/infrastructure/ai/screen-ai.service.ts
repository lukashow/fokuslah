import { Inject, Injectable } from '@nestjs/common';
import { ScreenClassificationSchema, type ScreenClassification } from '@fokuslah/schemas';
import type { RedactedTabContext } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider, type ScreenCallInput } from './ai-provider';
import type { QuotaTx } from './quota.repository';
import { QuotaService } from './quota.service';

/** The only exported dispatch path. Call once per eligible fresh check, never for a cache hit.
 * The feature supplies the authenticated owner, an owner-scoped context, and a validated JPEG.
 */
@Injectable()
export class ScreenAiService {
  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    @Inject(QuotaService) private readonly quota: QuotaService,
  ) {}

  async classify(
    userId: string,
    input: ScreenCallInput,
    hooks?: {
      beforeDispatch: () => Promise<RedactedTabContext | undefined>;
      commit: (tx: QuotaTx, verdict: ScreenClassification) => Promise<void>;
    },
  ) {
    const { value, quota } = await this.quota.runScreenCheck(
      userId,
      async (signal) => {
        const reviewedTabContext = await hooks?.beforeDispatch();
        if (signal.aborted) throw new AppException('AI_PROVIDER_UNAVAILABLE');
        const output = await this.provider.classifyScreen({
          ...input,
          context: reviewedTabContext ? { ...input.context, reviewedTabContext } : input.context,
          signal,
        });
        const parsed = ScreenClassificationSchema.safeParse(output.classification);
        if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
        return {
          value: parsed.data,
          ...(hooks && { commit: (tx: QuotaTx) => hooks.commit(tx, parsed.data) }),
          inputTokens: output.inputTokens,
          outputTokens: output.outputTokens,
        };
      },
      input.signal,
    );
    return { classification: value, quota };
  }
  status(userId: string, at?: Date) {
    return this.quota.screenStatus(userId, at);
  }
}
