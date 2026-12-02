import type { Area } from '../../src/shared/api';
export function memoryArea(): Area {
  const values = new Map<string, unknown>();
  return {
    async get(key) {
      return { [key]: values.get(key) };
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) values.set(key, value);
    },
    async remove(key) {
      values.delete(key);
    },
  };
}
