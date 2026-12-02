import { describe, expect, it } from 'vitest';
import { ExtensionCommandSchema, ExtensionSessionDisplaySchema } from './extension-message.schema';

describe('privileged browser commands are closed and content-free', () => {
  it('rejects retired session actions and rejects caller-selected navigation, hosts and targets', () => {
    const session = {
      type: 'SESSION',
      action: 'pause',
      expectedSessionId: 'd9efde41-2432-46d9-9725-244dc86cb332',
    };
    for (const action of ['pause', 'resume', 'end'])
      expect(ExtensionCommandSchema.safeParse({ ...session, action }).success).toBe(false);
    for (const raw of [
      { ...session, connectionId: 'other' },
      { ...session, action: 'claim-host' },
      { type: 'OPEN_WEB', destination: 'https://example.org' },
      { type: 'BLOCKED_VIEW', domain: 'example.org' },
    ])
      expect(ExtensionCommandSchema.safeParse(raw).success).toBe(false);
  });
  it('the background timer projection strips task context', () => {
    const now = '2026-12-02T00:00:00.000Z';
    const display = ExtensionSessionDisplaySchema.parse({
      id: 'd9efde41-2432-46d9-9725-244dc86cb332',
      name: 'Study',
      status: 'ACTIVE',
      currentPhase: 'FOCUS',
      runState: 'RUNNING',
      phasePlannedSeconds: 1500,
      phaseElapsedSeconds: 0,
      runStateChangedAt: now,
      serverTime: now,
      intendedActivity: 'private',
    });
    expect(display).not.toHaveProperty('intendedActivity');
  });
});
