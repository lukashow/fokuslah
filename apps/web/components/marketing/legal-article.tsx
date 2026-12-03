'use client';

import { Icon } from '@fokuslah/ui';
import { Reveal } from '@/components/motion/motion-primitives';

type Section = { heading: string; body: Record<string, string> };

/**
 * Static legal document renderer for the public privacy policy and
 * terms of service pages. Content comes from next-intl messages
 * (`t.raw('sections')` yields one object per numbered section with a
 * heading and numbered body paragraphs); sections reveal on scroll
 * (ADR 0028).
 */
export function LegalArticle({
  eyebrow,
  title,
  updated,
  sections,
}: {
  eyebrow: string;
  title: string;
  updated: string;
  sections: Record<string, Section>;
}) {
  return (
    <Reveal>
      <article>
        <header>
          <p className="text-xs font-medium tracking-wide text-[#6B7280] dark:text-[#9DA0A6]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-normal tracking-tight text-ink dark:text-white sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[#6B7280] dark:text-[#9DA0A6]">
            <Icon name="info-circle" className="size-3.5" aria-hidden="true" />
            {updated}
          </p>
        </header>
        <div className="mt-10 flex flex-col gap-10">
          {Object.values(sections).map((section) => (
            <section key={section.heading}>
              <h2 className="text-lg font-semibold text-[#111827] dark:text-white">
                {section.heading}
              </h2>
              {Object.values(section.body).map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-3 text-sm leading-relaxed text-[#374151] dark:text-[#B0B3B8]"
                >
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
      </article>
    </Reveal>
  );
}
