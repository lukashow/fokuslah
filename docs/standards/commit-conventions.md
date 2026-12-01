# Commit Conventions

- **Format:** `<type>(<scope>): <subject>`
- **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- **Scopes:** workspace names — `web`, `api`, `extension`, `android`, `schemas`, `db`, `shared`, `contracts`, `sdk`, `ui`, `config`, `docs`, `ci`, `repo` (root tooling, scripts, tools, Docker) — plus `guidelines` for root contributor guidelines. Use comma-separated scopes when needed (e.g. `api,web`).
- **Subject:** Use imperative mood, lowercase, concise, and under 72 characters. Do not end with a period.
- **Breaking changes:** Append `!` after the scope (e.g. `feat(api)!: remove legacy endpoint`).
- **Body:** Separate from the subject with a blank line. Explain why and how the change addresses the issue without repeating the subject.
- **Multiple changes:** Use bullet points in the body.
- **Trailer:** End with `Refs: <work item>` — a work package (`M2-03`), change request (`CR-0004`), ADR (`ADR 0020`), or issue (`#12`).
- **Size:** One smallest coherent unit per commit (see `AGENTS.md` §9).
- **Consistency:** Keep each commit focused on a single change and follow the same formatting.

**Example:**

```text
fix(ui): resolve navbar responsive layout

- Fix the root cause of the responsive layout issue
- Update navbar styles for consistent behavior
- Reference related issue if applicable

Refs: M5-04
```
