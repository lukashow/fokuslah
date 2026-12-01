/** M7 supplies a trusted, owner/connection/session-scoped snapshot, never DOM or storage flags. */
export type BindingScope = {
  owner: string;
  connection: string;
  sessionId?: string;
  shareToken?: string;
};
export type ScreenBinding = {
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
