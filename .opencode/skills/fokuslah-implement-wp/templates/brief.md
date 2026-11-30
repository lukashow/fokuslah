# Implementation Brief — <WP id>: <title>

**Specs:** <paths>
**Depends on:** <WPs, all Done? yes/no>

## In scope

| Type                    | IDs / items      |
| ----------------------- | ---------------- |
| Acceptance criteria     | AC-…             |
| Business rules          | BR-…             |
| Functional requirements | FR-…             |
| Endpoints               | `METHOD /path` … |
| Tables / migrations     | …                |
| Realtime events         | …                |
| UI routes / components  | …                |
| Error codes (new)       | …                |
| Constants (new)         | …                |
| i18n namespaces         | …                |

## Out of scope (explicitly)

- …

## Open questions

- none | …

## Commit plan

```text
1. feat(shared): …
2. feat(schemas): …
3. feat(db): … (+ migration)
4. feat(api): … repository method …
5. feat(api): … service method …
6. feat(api): … endpoint …
7. chore(contracts,sdk): regenerate openapi and sdk types
8. feat(web): … hook …
9. feat(web): … component …
10. feat(web): … translations …
11. test(web): … e2e …
12. docs(docs): mark <wp> done in project state
```

## AC → test mapping (fill during verification)

| AC   | Test (file › name)                 | Result |
| ---- | ---------------------------------- | ------ |
| AC-… | `apps/api/tests/….e2e.ts › AC-… …` | pass   |
