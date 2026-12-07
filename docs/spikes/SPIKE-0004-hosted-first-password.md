# SPIKE-0004: Does hosted Firebase support first-password-only attachment?

| Field | Value |
| --- | --- |
| Related WP / CR / ADR | M1-04 · [CR-0043](../change-requests/CR-0043-production-mailbox-password-setup.md) · [ADR 0038](../adr/0038-hosted-first-password-only.md) |
| Time box | CR-0043 qualification follow-up |
| Branch | Evidence recorded on `codex/cr-0043-password-option`; no prototype code to merge |
| Date | 2026-12-07 |

## 1. Question

Is there a supported hosted operation that rejects first-password setup for an existing password and guarantees exactly one winner when two password writes overlap, including writes outside the app, while preserving the Firebase UID?

## 2. Method

Compare the hosted QA probe recorded in CR-0043 with the public [account update API](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v1/accounts/update), [enumeration protection and linking guidance](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection), and [blocking events](https://firebase.google.com/docs/auth/extend-with-blocking-functions). Recheck the isolated localhost branch, and exercise the independent Web login option in a fresh Chrome Incognito window without submitting a credential.

## 3. Results

| Scenario | Observation | Consequence |
| --- | --- | --- |
| Authenticated linking against an existing hosted password | Recorded hosted probe returned HTTP 200; original password stopped working. | Reject this candidate. |
| Two simultaneous first-password requests | Recorded hosted probe returned HTTP 200 for both, with one final working password. | No atomic first-writer-only behavior. |
| Hosted account update and blocking functions | The public password-update interface provides no documented create-if-absent condition. The listed authentication triggers are not a universal credential-update hook with atomic access to password state. | Neither provides the required guard across reset, Settings, console, and other writers. |
| Isolated Chrome Login | Email present by default, no password field, both social buttons visible. **Use a password** revealed one password input; **Use an email link** removed it again. | Independent UI path works. This did not exercise credential submission, password creation or provider mutations. |

## 4. Conclusion & Recommendation

No supported Firebase operation meeting ADR 0038 was found. Confidence is high that the measured candidates are insufficient; absence of a documented operation is not proof that a future or provider-supported alternative cannot exist. Keep the hosted first-password guard. Do not add a Firebase admin write, turn off enumeration protection, or treat a local lock or a successful browser test as proof of atomic provider behavior.

If we want to continue without waiting for a provider-supported operation, seek explicit approval to design a bounded first-party password credential. The candidate must have **one password authority per eligible account**, preserve the single Fokuslah! account and existing Firebase UID, and use an owner-scoped insert-if-absent rather than an update. Eligibility for existing hosted accounts must be proven before enrollment, and an unknown, existing, or concurrently attachable upstream password excludes the account unless the new design formally controls that authority. This is an architecture investigation, not approval to add a shadow password or overwrite an existing one.

## 5. Follow-ups

- Obtain written provider confirmation of a first-write-only API, or approve drafting a separate credential-authority ADR with an explicit compatibility and reset/revocation plan.
- Only after that gate, run hosted positive setup and negative overwrite/race verification. Finally confirm Google, GitHub, and the new password sign in to the same test account from the approved entry points.
