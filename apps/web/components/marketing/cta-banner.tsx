import { getTranslations } from 'next-intl/server';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';

/**
 * Final CTA banner: deep terracotta card (the warm CTA counterpart of the
 * peach token) with white typography, black pill buttons with metallic
 * sphere knobs, and concentric ripple rings bleeding off the right edge.
 */
export async function CtaBanner() {
  const t = await getTranslations('landingCta');

  return (
    <section aria-labelledby="cta-title" className="mt-16 sm:mt-24">
      <div className="relative overflow-hidden rounded-[24px] bg-[#A8522F]">
        {/* Concentric ripple rings bleeding off the right edge */}
        <div
          className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2"
          aria-hidden="true"
        >
          <svg viewBox="0 0 260 420" className="h-[420px] w-[260px] sm:h-[520px] sm:w-[320px]">
            {[
              { r: 210, opacity: 0.15 },
              { r: 170, opacity: 0.25 },
              { r: 130, opacity: 0.4 },
              { r: 90, opacity: 0.6 },
              { r: 50, opacity: 0.95 },
            ].map((ring) => (
              <circle
                key={ring.r}
                cx="260"
                cy="210"
                r={ring.r}
                fill="none"
                stroke="rgb(255 255 255)"
                strokeOpacity={ring.opacity}
                strokeWidth="2"
              />
            ))}
          </svg>
        </div>

        <div className="relative p-10 pt-16 pb-16 sm:p-20">
          <div className="max-w-[55%]">
            <h2
              id="cta-title"
              className="text-balance text-4xl font-extrabold tracking-tight text-white sm:text-[48px]"
            >
              {t('heading')}
            </h2>
            <p className="mt-3 max-w-[440px] text-base leading-relaxed text-white/90">
              {t('body')}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <CtaButton href={APP_ROUTES.REGISTER} label={t('primary')} />
              <CtaButton href={APP_ROUTES.LOGIN} label={t('secondary')} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Black pill button with a metallic sphere knob on the right end. */
function CtaButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-6 rounded-full bg-black py-2.5 pl-6 pr-3 text-base font-medium text-white transition-all duration-200 hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#A8522F]"
    >
      {label}
      <span
        className="grid size-6 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_30%_30%,#FFFFFF_0%,#E5E7EB_45%,#9CA3AF_100%)] shadow-[inset_0_-2px_3px_rgb(0_0_0/0.18),0_1px_2px_rgb(0_0_0/0.35)]"
        aria-hidden="true"
      >
        <Icon name="arrow-right" className="size-3.5 text-black/70" />
      </span>
    </Link>
  );
}
