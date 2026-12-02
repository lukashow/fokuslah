import type { ExtensionCommand } from '@fokuslah/schemas';
import { browser } from 'wxt/browser';

export type { ExtensionCommand } from '@fokuslah/schemas';
export interface Snapshot {
  signedIn: boolean;
  enforcementAvailable: boolean;
  connected: boolean;
  goal: string | null;
  phase: string | null;
  sessionId: string | null;
  remainingSeconds: number | null;
  active: boolean;
  strictMode: boolean;
  validUntil: string | null;
  domainCount: number;
  blockedDomains: string[];
  nudge: boolean;
  nudgeAccountEnabled: boolean;
  unlockAvailable: boolean;
  focusLock: boolean;
  dailyLock: boolean;
  overrideEndsAt: string | null;
  progressMinutes: number | null;
  targetMinutes: number | null;
  blockedDomain: string | null;
}
export type Reply =
  | { ok: true; snapshot: Snapshot; privateSites?: { revision: string; domains: string[] } }
  | { ok: false; code: string };
export async function request(command: ExtensionCommand): Promise<Reply> {
  try {
    const reply: Reply | undefined = await browser.runtime.sendMessage(command);
    return reply ?? { ok: false, code: 'UNAVAILABLE' };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}
