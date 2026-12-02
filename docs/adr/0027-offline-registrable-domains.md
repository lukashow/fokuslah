# ADR 0027: Normalize target domains offline with tldts

**Status:** Accepted (2026-12-02, M4-02).

## Context

FR-SCR-07 and FR-ADM-02 require the same registrable domain for a user's target and a curated preset. Taking the last two labels confuses public suffixes such as `co.uk` with domains, and can merge unrelated tenants. Client-side normalization must not make third-party requests (PRV-09).

## Decision

Pin `tldts@6.1.86` as a direct dependency of `@fokuslah/shared`. Parse HTTP(S) URLs and bare hostnames with the platform URL parser, including IDN-to-ASCII conversion. Use the library's bundled Public Suffix List, including private suffixes, wildcard rules and exceptions. Reject IPs, suffix-only inputs and unknown suffixes. Store only the canonical registrable domain.

## Consequences

Server and client callers can share one deterministic, offline implementation. Private hosting tenants remain distinct (for example, `one.github.io` and `two.github.io`). The suffix snapshot adds bundle weight and can age; review version updates and rerun domain fixtures before upgrading. No runtime lookup, CDN, DNS probe or automatic list refresh is permitted.

## Alternatives Considered

A hand-maintained suffix table misses wildcard, exception and private rules. A live suffix service would add availability and privacy risks. Copying the list into the repository would duplicate packaging and maintenance work already done by the approved library.
