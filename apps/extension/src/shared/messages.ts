import type { ExtensionCommand } from '@fokuslah/schemas';
import { browser } from 'wxt/browser';

export type { ExtensionCommand } from '@fokuslah/schemas';
export interface PopupSnapshot {
  kind: 'POPUP';
  signedIn: boolean;
  enforcementAvailable: boolean;
  status: 'connected' | 'disconnected' | 'permissionNeeded';
}
export interface OptionsSnapshot {
  kind: 'OPTIONS';
  signedIn: boolean;
  enforcementAvailable: boolean;
  nudge: boolean;
  nudgeAccountEnabled: boolean;
}
export interface BlockedSnapshot {
  kind: 'BLOCKED_VIEW';
  active: boolean;
  unlockAvailable: boolean;
  blockedDomain: string | null;
  remainingSeconds: number | null;
}
export type Snapshot = PopupSnapshot | OptionsSnapshot | BlockedSnapshot;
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
