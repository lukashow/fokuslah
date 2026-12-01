import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TaskList } from '@/features/tasks';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('tasks');
  return { title: t('title') };
}

export default function TasksPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <TaskList />
    </div>
  );
}
