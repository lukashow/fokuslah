import { Inject, Injectable } from '@nestjs/common';
import type { SessionAiSummary } from '@fokuslah/schemas';
import { SessionAiSummarySchema } from '@fokuslah/schemas';
import { z } from 'zod';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider } from '../../infrastructure/ai/ai-provider';
import { FocusSessionsService } from './focus-sessions.service';
import { SESSION_AI_SUMMARY_SYSTEM } from './prompts/session-ai-summary.v1';

/**
 * The model only has to return the right shape. Lengths and counts are
 * normalized below before the stricter response contract is applied.
 */
const GENERATED_SUMMARY_SCHEMA = z.object({
  summary: z.string(),
  recommendations: z.array(z.string()),
});

function clampText(value: string, max: number): string {
  const text = value.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const wordEnd = cut.lastIndexOf(' ');
  return (wordEnd > max * 0.6 ? cut.slice(0, wordEnd) : cut).trim();
}

/** Generates the narrative card at the top of a session summary. */
@Injectable()
export class SessionAiSummaryService {
  constructor(
    private readonly sessions: FocusSessionsService,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
  ) {}

  async generate(userId: string, sessionId: string): Promise<SessionAiSummary> {
    const [summary, detail] = await Promise.all([
      this.sessions.summary(userId, sessionId),
      this.sessions.detail(userId, sessionId),
    ]);
    const titles = new Map(detail.session.tasks.map((task) => [task.taskId, task.title]));

    const { object } = await this.ai.generateJson({
      schema: GENERATED_SUMMARY_SCHEMA,
      system: SESSION_AI_SUMMARY_SYSTEM,
      prompt: 'Summarize this session and recommend what to do next time.',
      data: {
        name: summary.name,
        category: summary.category,
        status: summary.status,
        focusSeconds: summary.metrics.focusSeconds,
        productiveSeconds: summary.metrics.productiveSeconds,
        productivityPercent: summary.metrics.productivityPercent,
        violations: summary.metrics.violationCount,
        breaksSeconds: summary.metrics.breakSeconds,
        pausedSeconds: summary.metrics.pausedSeconds,
        perTask: summary.metrics.perTask.map((task) => ({
          title: titles.get(task.taskId) ?? 'Task',
          focusSeconds: task.focusSeconds,
          productiveSeconds: task.productiveSeconds,
        })),
        goals: summary.goals,
        tasksCompleted: summary.tasksCompleted.map((task) => task.title),
        tasksAdded: summary.tasksAdded.map((task) => task.title),
      },
    });

    const generated = object as { summary?: unknown; recommendations?: unknown } | null | undefined;
    const recommendations = Array.isArray(generated?.recommendations)
      ? [
          ...new Set(
            generated.recommendations
              .filter((item): item is string => typeof item === 'string')
              .map((item) => clampText(item, 200))
              .filter(Boolean),
          ),
        ].slice(0, 5)
      : [];
    const parsed = SessionAiSummarySchema.safeParse({
      summary: typeof generated?.summary === 'string' ? clampText(generated.summary, 800) : '',
      recommendations,
    });
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return parsed.data;
  }
}
