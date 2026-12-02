# CR-0015: Correct the AC-CAL-02 spring-DST fixture

| Field                         | Value                                |
| ----------------------------- | ------------------------------------ |
| Status                        | APPLIED                              |
| Requested by                  | lukashow                             |
| Date                          | 2026-12-02                           |
| Phase                         | P1 (M5)                              |
| Type                          | CLARIFICATION                        |
| Breaking for implemented code | no (no calendar code is implemented) |

## 1. Request (verbatim)

> "Fix the test input to 02:30–03:30 (Recommended)"

## 2. Interpretation

- AC-CAL-02 intends to prove BR-CAL-01's rule for a local time that does not exist on the
  spring-forward day: `Europe/Berlin`, 2026-03-29, the clock jumps 02:00 → 03:00.
- A window starting at 01:30 is a valid local time, so a result of only 03:00–03:30 cannot
  be produced by the stated rule. The start in the fixture is a typo.
- The fixture becomes an availability window 02:30–03:30: the start falls in the gap, so it
  shifts forward to the first valid instant (03:00); the end 03:30 is valid. Expected
  occurrence: 03:00–03:30 local (01:00Z–01:30Z).
- BR-CAL-01 itself is unchanged; only the acceptance-test fixture and its expected value are
  made internally consistent.

## 3. Decisions

| #   | Question                                                                     | Decision                                                                | Decided by                         |
| --- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------- |
| 1   | Which side of AC-CAL-02 is wrong?                                            | The input window start (01:30 → 02:30); the expected 03:00–03:30 stands | user (recommended option accepted) |
| 2   | Does the resolved start shift by the gap or clamp to the transition instant? | Clamp to the first valid instant (03:00), as BR-CAL-01 states           | agent recommendation accepted      |
| 3   | Any change to BR-CAL-01?                                                     | No                                                                      | agent recommendation accepted      |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                            | Edit                                                               | New/changed IDs       |
| --- | ----------------------------------------- | ------------------------------------------------------------------ | --------------------- |
| 1   | `docs/features/calendar.md` §10 AC-CAL-02 | Window `01:30–03:30` → `02:30–03:30`, expected `03:00–03:30` stays | AC-CAL-02 (text only) |
| 2   | `docs/change-requests/README.md` index    | Add this CR                                                        | CR-0015               |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                               |
| --------------------------------------------- | ---------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | None (M5-01 is not started; no calendar code exists) |
| New / changed WPs in ROADMAP                  | None                                                 |
| Database / API breaking?                      | No                                                   |
| New dependencies / ADR needed?                | No                                                   |

### 4.3 Risks & open points

- Implementers must resolve a non-existent local time to the transition instant, not to
  "wall time + gap"; the M5-01 unit test pins this.
- Ambiguous autumn times keep BR-CAL-01's "first occurrence" rule and are covered by a
  separate unit test.

## 5. Application Log

| Commit    | Summary                                                |
| --------- | ------------------------------------------------------ |
| `bd0ad88` | `docs(docs): correct the AC-CAL-02 spring-DST fixture` |

Applied on 2026-12-02 on `feat/m5-01-scheduling-core`. Documentation only; no code,
migration or feature flag changed. `pnpm docs:check` passes after the edit.
