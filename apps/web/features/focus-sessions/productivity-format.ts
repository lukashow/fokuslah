/** The API already computes BR-PRD-05 precision, in percent units (not a ratio). */
export const productivityFormat = {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
} as const;
