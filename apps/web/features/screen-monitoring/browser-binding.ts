/** M7 supplies a trusted, owner/connection/session-scoped snapshot, never DOM or storage flags. */
export type BindingScope = {
  owner: string;
  connection: string;
  sessionId?: string;
  shareToken?: string;
};
export type ScreenBinding = {
  bindingId?: string;
  fallbackLease?: string;
  probing?: boolean;
  readiness: 'READY' | 'MISSING' | 'BUSY' | 'PERMISSION' | 'ERROR';
  privacy: 'ELIGIBLE' | 'UNKNOWN' | 'EXCLUDED';
  generation: number;
  /** M7 verifies share-to-tab association independently; never echo the caller's token. */
  matchedShareToken?: string;
};
export interface BindingSource {
  read(scope: BindingScope): ScreenBinding;
  subscribe(change: () => void): () => void;
  refresh(scope: BindingScope): void;
  requestFallback?(scope: BindingScope): Promise<boolean>;
  /** A setup choice was explicitly removed; not a setup-to-session navigation. */
  release?(scope: BindingScope): void;
  confirmSample?(
    scope: BindingScope,
    generation: number,
    signal: AbortSignal,
    tabAt?: string,
  ): Promise<boolean>;
  watch?(scope: BindingScope): () => void;
  onSurfaceRequest?(
    scope: BindingScope,
    prove: (requestId: string) => Promise<string | null>,
  ): () => void;
  /** Live-only delivery. The trusted adapter checks installation + host + document revision;
   * the domain never becomes part of a UI/query/store snapshot or a replayable event. */
  subscribeTab?(
    scope: BindingScope,
    receive: (signal: { domain: string; at: number; generation: number }) => void,
  ): () => void;
}
export const unavailable: ScreenBinding = {
  readiness: 'MISSING',
  privacy: 'UNKNOWN',
  generation: 0,
};
export const browserBinding: BindingSource = {
  read: () => unavailable,
  subscribe: () => () => undefined,
  refresh: () => undefined,
};
export function canPick(binding: ScreenBinding, consent: boolean) {
  return consent && binding.readiness === 'READY';
}
/** Ready-to-start is distinct from permission to sample this exact selected surface. */
export function sharePrivacy(
  binding: ScreenBinding,
  selectedToken?: string,
): ScreenBinding['privacy'] {
  return binding.readiness === 'READY' &&
    selectedToken &&
    binding.matchedShareToken === selectedToken
    ? binding.privacy
    : 'UNKNOWN';
}
