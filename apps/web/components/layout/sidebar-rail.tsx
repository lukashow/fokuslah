'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { APP_NAV, isNavActive } from './nav';

/** Icon rail from the supplied design, shown beside the content on large screens. */
export function SidebarRail() {
  const t = useTranslations('shell');
  const pathname = usePathname();

  return (
    <aside
      aria-label={t('nav.label')}
      className="sticky top-6 hidden flex-col items-center gap-2 rounded-control border border-white/80 bg-white/90 p-2 shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-[#1d1e24]/90 lg:flex"
    >
      {APP_NAV.map((item) => {
        const active = isNavActive(pathname, item.href);
        const label = t(`nav.${item.labelKey}`);
        return (
          <Link
            key={item.href}
            href={item.href}
            title={label}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'grid size-10 place-items-center rounded-control transition-colors',
              active
                ? 'bg-ink text-white'
                : 'text-muted-foreground hover:bg-black/5 hover:text-ink dark:hover:bg-white/10 dark:hover:text-white',
            )}
          >
            <Icon name={item.icon} className="size-4" />
          </Link>
        );
      })}
    </aside>
  );
}
