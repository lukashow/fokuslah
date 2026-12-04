/** M7 supplies a trusted, owner/connection/session-scoped snapshot, never DOM or storage flags. */
export type BindingScope = {
  owner: string;
  connection: string;
  sessionId?: string;
  shareToken?: string;
};
/** CR-0024: browser-only is the only mode; the binding status is the fallback lease. */
export type ScreenBinding = {
  fallbackLease?: string;
  generation: number;
};
export interface BindingSource {
  read(scope: BindingScope): ScreenBinding;
  subscribe(change: () => void): () => void;
  refresh(scope: BindingScope): void;
  /** True for a grant, false for an explicit denial, undefined when proof is unavailable. */
  requestFallback?(scope: BindingScope): Promise<boolean | undefined>;
  /** A setup choice was explicitly removed; not a setup-to-session navigation. */
  release?(scope: BindingScope): void;
  watch?(scope: BindingScope): () => void;
}
export const unavailable: ScreenBinding = {
  generation: 0,
};
export const browserBinding: BindingSource = {
  read: () => unavailable,
  subscribe: () => () => undefined,
  refresh: () => undefined,
};
