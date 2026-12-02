/** BR-CAL-06: warnings attached to a flexible occurrence that could not be placed. */
export const FLEXIBLE_PLACEMENT_WARNINGS = ['FLEXIBLE_UNPLACED'] as const;
export type FlexiblePlacementWarning = (typeof FLEXIBLE_PLACEMENT_WARNINGS)[number];
