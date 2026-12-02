# CR-0016: Snap the calendar drag default duration to the grid

| Field                         | Value                        |
| ----------------------------- | ---------------------------- |
| Status                        | PROPOSED                     |
| Requested by                  | agent (M5-04 implementation) |
| Date                          | 2026-12-02                   |
| Phase                         | P1 (M5)                      |
| Type                          | CLARIFICATION                |
| Breaking for implemented code | no                           |

## 1. Request (verbatim)

> Calendar §3 says a dragged task gets `estimatedMinutes` clamped to 25–120, else **50**,
> while BR-CAL-04 only permits 15-minute-aligned blocks. 50 is not a multiple of 15, so the
> API correctly rejects the default. Snap the default to the grid.

## 2. Interpretation

- Drag-to-plan must always produce a valid block; the server (and DB check) enforce the grid.
- Use the clamped estimate when it is on the grid, otherwise round to the nearest 15 minutes;
  the 50-minute default becomes 45 minutes.
- No change to user-set durations or the 15–240 range.

## 3. Decisions

| #   | Question                   | Decision                                         | Decided by |
| --- | -------------------------- | ------------------------------------------------ | ---------- |
| 1   | Which default replaces 50? | Snap the requested default to the nearest 15 min | agent      |

## 4. Impact Analysis

| #   | File & section                 | Edit                                                                                         |
| --- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| 1   | `docs/features/calendar.md` §3 | Default length: `estimatedMinutes` clamped 25–120 **snapped to the 15-minute grid**, else 45 |

## 5. Application Log

Applied on 2026-12-02 with M5-04: the drag default is snapped to the 15-minute grid (50 → 45).
