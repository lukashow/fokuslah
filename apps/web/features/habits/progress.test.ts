import { describe, expect, it } from 'vitest';
import { currentWeekCount, heatmapLevel } from './progress';

describe('currentWeekCount', () => {
  it('counts only occurrences in the current Monday-start week', () => {
    expect(
      currentWeekCount(
        [
          { localDate: '2026-03-01', count: 3 },
          { localDate: '2026-03-02', count: 1 },
          { localDate: '2026-03-03', count: 2 },
        ],
        '2026-03-04',
        'MONDAY',
      ),
    ).toBe(3);
  });

  it('caps heatmap intensity at the daily target', () => {
    expect(heatmapLevel(10, 10)).toBe(4);
    expect(heatmapLevel(20, 10)).toBe(4);
    expect(heatmapLevel(0, 10)).toBe(0);
  });
});
