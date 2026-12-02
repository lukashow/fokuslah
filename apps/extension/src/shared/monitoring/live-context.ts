import { ScreenLiveRequestSchema } from '@fokuslah/schemas';
import { reviewedTabContext, screenDocumentProof, type RedactedTabContext } from '@fokuslah/shared';
import type { FocusedWindow, TabObservation } from './page-eligibility';
import { assessActivePage } from './page-eligibility';

type Request = { requestId: string; bindingId: string; sessionId: string; generation: number };
/** Privileged, release-audited adapter. Implementations must bind the actual captured
 * document, not merely match an origin, an active tab, a route or a host-supplied UUID. */
export interface VerifiedDocument {
  tabId: number;
  origin: string;
  handle: string;
  current(): boolean;
}
export interface ContextPort {
  webOrigin: string;
  current(req: Request): boolean;
  frame(): Promise<{ win: FocusedWindow | null; tab: TabObservation & { title?: string } }>;
  isPrivate(domain: string): boolean | undefined;
  // Absent in production until an audited document-identity integration exists.
  consume?: (req: Request) => Promise<VerifiedDocument | null>;
}
export type ContextReply = { requestId: string; proof: string; context: RedactedTabContext } | null;

/** One live, authenticated, server-consent-checked demand, not an active-tab event.
 * Consume the independent one-use proof before attempting to access a tab title. */
export async function liveContext(raw: unknown, p: ContextPort): Promise<ContextReply> {
  const parsed = ScreenLiveRequestSchema.safeParse(raw);
  if (!parsed.success || !p.consume) return null;
  const req = parsed.data;
  try {
    if (!p.current(req)) return null;
    const doc = await p.consume(req);
    if (!doc || !doc.current() || !p.current(req)) return null;
    const digest = await screenDocumentProof(req.requestId, doc.origin, doc.handle);
    if (!digest || !doc.current() || !p.current(req)) return null;
    const { tab, win } = await p.frame();
    if (tab.id !== doc.tabId || !tab.url || !doc.current() || !p.current(req)) return null;
    const page = assessActivePage(tab, win, p.webOrigin, p.isPrivate, () => doc.current());
    if (page.privacy !== 'ELIGIBLE' || new URL(tab.url).origin !== doc.origin) return null;
    const context = reviewedTabContext(tab.url, () => tab.title);
    return context && doc.current() && p.current(req)
      ? { requestId: req.requestId, proof: digest, context }
      : null;
  } catch {
    return null;
  }
}
