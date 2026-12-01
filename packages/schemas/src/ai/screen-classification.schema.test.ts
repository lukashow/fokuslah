import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ScreenClassificationSchema } from './screen-classification.schema';

const relevant = {
  relevance: 'RELEVANT',
  category: null,
  confidence: 0.7,
  reasonCode: 'MATCHES_ACTIVITY',
};

describe('ScreenClassificationSchema', () => {
  it('accepts the three verdicts, including ambiguous zero-confidence and fully confident results', () => {
    for (const sample of [
      relevant,
      {
        relevance: 'IRRELEVANT',
        category: 'GAMING',
        confidence: 1,
        reasonCode: 'ENTERTAINMENT_CONTENT',
      },
      { relevance: 'UNCERTAIN', category: null, confidence: 0, reasonCode: 'AMBIGUOUS' },
    ])
      expect(ScreenClassificationSchema.parse(sample)).toEqual(sample);
  });

  it.each([
    { relevance: 'ERROR' },
    { category: 'UNKNOWN' },
    { reasonCode: 'I saw a private document' },
    { confidence: '0.7' },
    { confidence: -0.01 },
    { confidence: 1.01 },
    { confidence: NaN },
    { category: undefined },
    { reasonCode: undefined },
    { reasoning: 'private text' },
  ])('rejects out-of-contract output rather than coercing, stripping or storing it', (patch) => {
    expect(ScreenClassificationSchema.safeParse({ ...relevant, ...patch }).success).toBe(false);
  });

  it('emits a closed JSON schema with required fields, including nullable category', () => {
    expect(z.toJSONSchema(ScreenClassificationSchema)).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['relevance', 'category', 'confidence', 'reasonCode'],
    });
  });
});
