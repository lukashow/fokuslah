import { describe, expect, it } from 'vitest';
import { HABIT_ICON_NAMES } from '@fokuslah/shared';
import { ICONS } from '../src/icons/registry';

describe('icon registry', () => {
  it('contains every icon name that user data may store', () => {
    for (const name of HABIT_ICON_NAMES) {
      expect(ICONS).toHaveProperty(name);
    }
  });

  it('only uses literal Tabler icon classes', () => {
    for (const value of Object.values(ICONS)) {
      expect(value).toMatch(/^icon-\[tabler--[a-z0-9-]+\]$/);
    }
  });
});
