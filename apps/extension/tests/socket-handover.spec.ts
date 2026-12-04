import { expect, it, vi } from 'vitest';
import { createSocketHandover } from '../src/shared/socket-handover';

it('regression: a rejected or pending JWT replacement does not drop the registered socket (FR-DEV-06)', () => {
  const old = { disconnect: vi.fn() };
  const rejected = { disconnect: vi.fn() };
  const replacement = { disconnect: vi.fn() };
  const handover = createSocketHandover<typeof old>();
  handover.stage('old', old);
  expect(handover.promote(old)).toBe(true);
  handover.stage('rejected', rejected);
  expect(handover.current()).toBe(old);
  handover.abandon(rejected);
  expect(old.disconnect).not.toHaveBeenCalled();
  expect(handover.promote(rejected)).toBe(false);
  expect(rejected.disconnect).toHaveBeenCalledOnce();
  handover.stage('new', replacement);
  old.disconnect.mockImplementation(() => expect(handover.current()).toBe(replacement));
  expect(handover.promote(replacement)).toBe(true);
  expect(old.disconnect).toHaveBeenCalledOnce();
  handover.clear();
  expect(replacement.disconnect).toHaveBeenCalledOnce();
});
