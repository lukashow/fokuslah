# CR-0038: Complete account linking from Web sign-in

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Requester |
| Date | 2026-12-06 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No; preserve existing sessions and APIs |

## 1. Request (verbatim)

> change: it can link automatically together from sign in page

## 2. Proposed behavior

- When a user tries a new provider on Web sign-in and its verified email belongs to an existing account, offer to connect that method in the sign-in flow. Explain that the existing account and data will be kept; do not send the user to Settings to start over.
- Require proof of the existing account. Reuse valid recent proof from the same live Web session when available (CR-0036); otherwise ask once for the original method. After explicit consent and both checks succeed, complete the link and continue into the existing account automatically.
- A matching email alone never grants access. Reject unverified or mismatched email, a target identity attached to another account, revoked or stale proof, and replay. A failed or cancelled attempt changes no approved sign-in method. Do not create a second account or merge account data.
- Preserve legacy and companion compatibility, default-off flags, and ordinary sign-in for methods already linked. This proposal neither retires the legacy form (CR-0037) nor approves an attachment design (ADR 0035).

## 3. Impact and acceptance

- Update Auth feature rules FR-AUTH-15/16 and AC-AUTH-13, owner permissions, Web auth architecture, and the three localized conflict screens after approval. Keep the existing no-email-only-linking rule, provider isolation, and account ownership checks.
- Test locally in Chromium and Firefox: Google → GitHub collision completes in sign-in after both proofs, recent owner proof is reused where available, existing user ID/data/role are unchanged, and cancelling, mismatch, replay, or another account’s identity leaves the original sign-ins intact.
- Confirm the provider attachment and attempt handling with the approved architecture before implementation. No push or production changes are part of this proposal.

The requester approved this sign-in flow on 2026-12-06. Implementation still depends on the shared provider-attachment design with CR-0036.
