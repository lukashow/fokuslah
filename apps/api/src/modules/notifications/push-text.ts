import type { Locale, NotificationType } from '@fokuslah/shared';

interface PushText {
  title: string;
  body: string;
}

/**
 * NR-06: server-rendered push copy contains no task titles, large task names or
 * metrics. Types whose push trigger lands later (M2+) get their text added with
 * that trigger; a missing entry is a programming error, never a fallback to raw
 * data.
 */
export const PUSH_TEXTS: Partial<Record<NotificationType, Record<Locale, PushText>>> = {
  GOAL_ACHIEVED: {
    en: { title: 'Goal achieved', body: 'You reached your focus goal. Keep the streak going.' },
    ms: { title: 'Sasaran tercapai', body: 'Anda mencapai sasaran fokus. Teruskan momentum.' },
    'zh-CN': { title: '目标已达成', body: '你达成了专注目标，继续保持。' },
  },
  SESSION_HOST_LOST: {
    en: { title: 'Focus session lost its host', body: 'Reopen Fokuslah! to keep your session.' },
    ms: {
      title: 'Sesi fokus kehilangan hos',
      body: 'Buka semula Fokuslah! untuk meneruskan sesi.',
    },
    'zh-CN': { title: '专注会话已失去主机', body: '请重新打开 Fokuslah! 以继续会话。' },
  },
  TASK_BLOCK_STARTING: {
    en: {
      title: 'Planned block starting soon',
      body: 'A planned focus block starts in 5 minutes.',
    },
    ms: {
      title: 'Blok dirancang akan bermula',
      body: 'Blok fokus yang dirancang bermula dalam 5 minit.',
    },
    'zh-CN': { title: '计划时段即将开始', body: '一个计划的专注时段将在 5 分钟后开始。' },
  },
};
