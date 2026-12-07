import { describe, expect, it } from 'vitest';
import { ReplaceAvailabilityWindowsSchema } from '@fokuslah/schemas';
import { TIME_WINDOWS } from './types';

/**
 * Every preset is sent straight to `PUT /availability-windows`, which requires
 * times on the 15-minute grid. A preset outside the grid fails server
 * validation when the user selects it.
 */
describe('onboarding time-window presets', () => {
  it.each(Object.keys(TIME_WINDOWS) as Array<keyof typeof TIME_WINDOWS>)(
    'keeps the %s preset on the calendar grid',
    (key) => {
      const window = TIME_WINDOWS[key];
      expect(() =>
        ReplaceAvailabilityWindowsSchema.parse({
          windows: [
            {
              weekday: 'MONDAY',
              startTime: window.startTime,
              endTime: window.endTime,
              isPreferred: true,
            },
          ],
        }),
      ).not.toThrow();
    },
  );
});
