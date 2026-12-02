# ADR 0028: Framer Motion for landing-page motion

**Status:** Accepted (2026-12-02, user-approved in session; landing-page premium motion work).

## Context

The marketing landing page needs an Apple/Stripe/Linear/Vercel-grade motion layer: scroll-triggered section reveals, staggered card/text entrances, slow floating background elements, hover micro-interactions on buttons/cards/nav, subtle animated gradient atmosphere, and smooth page-load transitions. All of it must stay GPU-composited (transform/opacity), remain under 60fps, and honor `prefers-reduced-motion`. `framer-motion` is not in the approved dependency list (`architecture/overview.md` §8); AGENTS.md §8.2 requires approval plus an ADR for any dependency outside that list. A pure CSS/IntersectionObserver alternative was considered (no dependency, Server-Component friendly) but the user explicitly chose Framer Motion for richer orchestration.

## Decision

Add `framer-motion` (latest stable at M0 policy: currently 12.x) as a runtime dependency of `@fokuslah/web` only. Use it on the marketing surface exclusively: hero, feature split, bento grid, testimonials, CTA, footer, and the marketing header. Restrict usage to:

- `motion` components animating **only** `transform` and `opacity` (never layout-triggering properties such as width/height/top/left or box-shadow springs).
- `whileInView` with `viewport: { once: true, margin: '-100px' }` for scroll reveals, with staggered children via `transition: { delay: index * <small> }` capped so total entrance duration stays under ~600ms per section.
- `whileHover`/`whileTap` micro-interactions on buttons, cards and nav items; no bouncing easing (`easeOut`/`easeInOut` families only), no large overshoot.
- Continuous ambient motion (floating background shapes, gradient drift) via slow, long-duration, low-amplitude loops that pause via `useReducedMotion`.
- `MotionConfig reducedMotion="user"` at the marketing root so every animation degrades gracefully when the OS setting is on.
- Page-load transition: a one-shot fade/rise of the hero on mount; no route-blocking transitions.

Marketing sections animated with Framer Motion become client components (`'use client'`); their copy stays in next-intl messages (server translations continue to work through the existing message pipeline). Non-marketing app screens (dashboard, onboarding, auth) keep the existing React Server Component + CSS approach and must not adopt Framer Motion without a further decision.

## Consequences

The landing bundle grows by roughly 30–50kb min+gzip for the marketing route. Marketing sections using motion become client components, losing Server-Component rendering for those subtrees; static marketing copy is small, so the trade-off is acceptable. The animation API stays declarative and testable. Reduced-motion support is centralized in `MotionConfig`. Any future adoption beyond the marketing surface requires revisiting this ADR. No third-party network requests are introduced (PRV-09 unaffected); framer-motion is fully client-side.

## Alternatives Considered

- **CSS keyframes + IntersectionObserver stub (no dependency):** keeps sections as Server Components and zero bundle cost, but orchestration (stagger, variants, springs, gesture state) becomes hand-rolled and harder to keep consistent. Rejected by the user in favor of Framer Motion.
- **GSAP:** more power for timeline-heavy work, but it is not React-first, carries a different licensing posture for some plugins, and exceeds the need.
- **motion-one (the `motion` package):** smaller, but the React bindings and variant system that justify the choice are the Framer Motion feature set.
