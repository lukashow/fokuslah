---
description: Audit Fokuslah! documentation consistency with the read-only docs auditor (optionally scoped to files or a CR)
agent: fokuslah-docs-auditor
subagent: true
---

Audit the documentation. Scope: $ARGUMENTS (default: all docs, AGENTS.md, DEVELOPER_GUIDELINES.md, .opencode).

Automated check output:

!`node tools/lint/check-docs.mjs 2>&1 | tail -n 40`
