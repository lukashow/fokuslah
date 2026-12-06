import { Inject, Injectable } from '@nestjs/common';
import { HABIT_ICON_NAMES } from '@fokuslah/shared';
import type { HabitPlan } from '@fokuslah/schemas';
import { HabitPlanSchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider } from '../../infrastructure/ai/ai-provider';
import { HABIT_PLAN_SYSTEM } from './prompts/habit-plan.v1';

/** Proposes a small habit plan for the onboarding-style builder. */
@Injectable()
export class HabitPlanService {
  constructor(@Inject(AI_PROVIDER) private readonly ai: AiProvider) {}

  async plan(target: string): Promise<HabitPlan> {
    const { object } = await this.ai.generateJson({
      schema: HabitPlanSchema,
      system: HABIT_PLAN_SYSTEM,
      prompt: 'Turn this target into a small habit plan.',
      data: { target, icons: HABIT_ICON_NAMES },
    });

    const parsed = HabitPlanSchema.safeParse(object);
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return parsed.data;
  }
}
