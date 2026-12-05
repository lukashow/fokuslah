import { Inject, Injectable } from '@nestjs/common';
import type { SessionAiSummary } from '@fokuslah/schemas';
import { SessionAiSummarySchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { AI_PROVIDER, type AiProvider } from '../../infrastructure/ai/ai-provider';
import { FocusSessionsService } from './focus-sessions.service';
import { SESSION_AI_SUMMARY_SYSTEM } from './prompts/session-ai-summary.v1';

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
      schema: SessionAiSummarySchema,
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

    const parsed = SessionAiSummarySchema.safeParse(object);
    if (!parsed.success) throw new AppException('AI_INVALID_OUTPUT');
    return parsed.data;
  }
}
