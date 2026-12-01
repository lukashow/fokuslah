# CR-0014: Keep the P1 Android companion and restore the P2 extras

| Field        | Value                           |
| ------------ | ------------------------------- |
| Status       | APPLIED                         |
| Requested by | Requester (chat)                |
| Date         | 2026-12-02                      |
| Phase        | P1 (M3, M8) and P2 (M14)        |
| Type         | CHANGE_BEHAVIOR · TECH_DECISION |

## 1. Request

Four parallel branches were merged into `master`: the Android companion expansion
(`CR-0010`), the calendar/planner expansion (`CR-0011`), the hand-activity
monitoring CR (`CR-0012`) and the Android hand-detection companion CR (`CR-0013`).

`CR-0013` moved the Android companion into Phase 1 and declared Phase 2 empty,
while `CR-0010` specified Phase 2 Android extras. The requester resolved the
conflict explicitly: **both the P1 companion and the P2 extras are required.**

## 2. Decision

- **M8 stays in Phase 1** as CR-0013 defines it: the Android app is the camera
  companion (Companion Offers, on-device hand engine, calibration) and enforces
  focus (app blocking, notification holding behind `FEATURE_ENFORCEMENT`).
- **Phase 2 is restored** as milestone **M14** with the CR-0010 extras that are
  not part of the P1 companion: app profiles and optional local usage insights
  (M14-01), desktop-session pickup (M14-02), the optional status widget/tile
  (M14-03) and the `v2.0.0` release (M14-04).
- The statement in CR-0013 that Phase 2 becomes empty is superseded for the
  extras only; its P1 scope, WP split and Phase-1 placement stand.
- **Android requirement IDs** are shared by both scopes. The P2 criteria that
  collided with the P1 companion range were renumbered:
  `AC-AND-08…11 → AC-AND-14…17`, `AC-DEV-08 → AC-DEV-11`,
  `AC-ENF-12 → AC-ENF-14`, `FR-AND-09…12 → FR-AND-14…17`,
  `FR-DEV-09 → FR-DEV-11`. The P1 companion keeps `AC-AND-08…11`,
  `AC-DEV-08`, `AC-ENF-12`, `FR-AND-09…12` and `FR-DEV-09`.
- **ADR numbering:** the accepted native-hand-detection ADR keeps `ADR 0022`;
  the proposed ADRs moved to `0023` (status widget), `0024` (pickup runtime),
  `0025` (timetable parser) and `0026` (server document OCR).

## 3. CR renumbering applied while merging

| Original ID | Final ID | Reason                                                            |
| ----------- | -------- | ----------------------------------------------------------------- |
| CR-0007     | CR-0010  | `master` already used CR-0007 for the notification dedupe window. |
| CR-0008     | CR-0011  | `master` already used CR-0008 for the disposable test Redis.      |
| CR-0009     | CR-0012  | `master` already used CR-0009 for the AC-ANL-08 deferral.         |
| CR-0010     | CR-0013  | The number was needed by the renumbered Android companion CR.     |

`CR-0012` and `CR-0013` were renumbered in the hand-companion branch; the ADR and
cross-branch references were updated at the same time.

## 4. Interaction

- CR-0010's P2 rules, IDs and WPs remain authoritative for the extras, mapped to
  M14 by this CR.
- CR-0013's P1 scope, rules and WPs remain authoritative for the companion.
- Where the two rules overlap (`BR-MON-03`, `BR-MON-18/19`, `BR-PAIR-03/04`), the
  merged text keeps the P1 rules and adds the P2 pickup exception explicitly;
  the P2 pickup source remains privacy-gated and disabled until cleared.

## 5. Application Log

Applied on 2026-12-02 during the merge of the four incoming branches into
`master`. Documentation only; no code, migration or feature flag changed.
`pnpm docs:check` passes after the merge.
