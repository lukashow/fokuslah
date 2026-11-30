# ADR 0018: Internationalization with next-intl (English, Malay, Simplified Chinese)

## Context

Users can choose their language. The target audience is in Malaysia.

## Decision

Use `next-intl` in the web app with locale-prefixed routes (`localePrefix: 'always'`) for `en` (default), `ms`, and `zh-CN`. The extension uses browser i18n (`_locales`) for manifest strings and JSON messages for its UI; Android uses resource folders `values`, `values-ms`, `values-zh-rCN`. Server-rendered emails and pushes use per-locale templates. A check script ensures all locales have identical keys.

## Consequences

- No hard-coded user-facing strings; every UI change touches three message files.

## Alternatives Considered

- **i18next / react-i18next:** Mature, but next-intl integrates better with the App Router and Server Components.
- **English only:** Conflicts with the language preference in scope.
