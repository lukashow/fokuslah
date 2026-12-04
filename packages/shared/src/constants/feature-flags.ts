/**
 * Phase release flags (BR-GEN-06). Endpoints and UI of an unreleased phase
 * stay behind their flag and respond `404 FEATURE_DISABLED` while it is off.
 */
export const FEATURE_FLAGS = {
  BROWSER_ENFORCEMENT: 'FEATURE_BROWSER_ENFORCEMENT',
  ENFORCEMENT: 'FEATURE_ENFORCEMENT',
  AI_PLANNING: 'FEATURE_AI_PLANNING',
  SOCIAL: 'FEATURE_SOCIAL',
} as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[keyof typeof FEATURE_FLAGS];
