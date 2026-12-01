import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { screenEvidenceSigner } from '../screen-evidence-revision';

describe('opaque screen evidence revision', () => {
  it('matches across independent same-deployment instances, changes on secret rotation or context revision', () => {
    const secret = randomBytes(32).toString('hex');
    const one = screenEvidenceSigner(secret),
      replica = screenEvidenceSigner(secret);
    const rotated = screenEvidenceSigner(randomBytes(32).toString('hex'));
    const context = ['user-one', 'session', 'private title', { targetRow: 'revision-one' }];
    const revision = one(context);
    expect(revision).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(replica(context)).toBe(revision);
    expect(rotated(context)).not.toBe(revision);
    expect(replica(['user-two', ...context.slice(1)])).not.toBe(revision);
    expect(replica([...context, 'revision-two'])).not.toBe(revision);
  });
});
