import type { SessionCategory } from '../enums';

export interface DefaultableTask {
  id: string;
  title: string;
  largeTaskId?: string | null;
}

export interface DefaultableLargeTask {
  id: string;
  title: string;
  sessionCategory?: SessionCategory | null;
  /** Item topics are plain titles; never content from documents. */
  topics?: readonly string[];
}

export interface SessionDefaults {
  name: string;
  intendedActivity: string;
  category: SessionCategory;
}

/**
 * BR-SES-19: editable defaults built from the selected tasks. The current task is
 * the first selection; the large task contributes its category and first topics.
 */
export function buildSessionDefaults(
  tasks: readonly DefaultableTask[],
  largeTasks: readonly DefaultableLargeTask[],
  defaultCategory: SessionCategory = 'WORK',
): SessionDefaults {
  const current = tasks[0];
  if (!current) {
    return { name: 'Focus session', intendedActivity: 'Focus session', category: defaultCategory };
  }
  const parts = tasks.map((task) => {
    const parent = task.largeTaskId
      ? largeTasks.find((item) => item.id === task.largeTaskId)
      : undefined;
    if (!parent) return task.title;
    const topics = (parent.topics ?? []).slice(0, 5).join(', ');
    return topics
      ? `${task.title} — ${parent.title}: ${topics}`
      : `${task.title} — ${parent.title}`;
  });
  const currentLarge = current.largeTaskId
    ? largeTasks.find((item) => item.id === current.largeTaskId)
    : undefined;
  return {
    name: current.title.slice(0, 100),
    intendedActivity: parts.join('; ').slice(0, 500),
    category: currentLarge?.sessionCategory ?? defaultCategory,
  };
}
