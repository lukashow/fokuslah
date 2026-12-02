import { expect, it } from 'vitest';
import {
  ExtensionPrivacySchema,
  ScreenContextReplySchema,
  ScreenLiveRequestSchema,
  ScreenPrivacyReplySchema,
} from './binding.schema';

const id = 'ace09a98-2124-49e9-88e0-23176a66cb2b';
it('exclusion has no site identity and does not permit a free-form explanation', () => {
  const event = { bindingId: id, generation: 2, readiness: 'READY', privacy: 'EXCLUDED' };
  expect(ExtensionPrivacySchema.parse(event)).toEqual(event);
  for (const field of ['domain', 'url', 'reason', 'title'])
    expect(ExtensionPrivacySchema.safeParse({ ...event, [field]: 'private' }).success).toBe(false);
});
it('matches a single live request, not an owner-asserted or private-page payload', () => {
  const request = { requestId: id, bindingId: id, sessionId: id, generation: 4 };
  expect(ScreenLiveRequestSchema.safeParse(request).success).toBe(true);
  expect(ScreenLiveRequestSchema.safeParse({ ...request, userId: id }).success).toBe(false);
  expect(ScreenPrivacyReplySchema.safeParse({ requestId: id, ok: true }).success).toBe(true);
  expect(
    ScreenPrivacyReplySchema.safeParse({ requestId: id, ok: true, url: 'private' }).success,
  ).toBe(false);
});
it('enrichment rejects a private title, arbitrary route, identity, or extra fields', () => {
  const envelope = { requestId: id, proof: '3'.repeat(64) };
  const context = {
    domain: 'github.com',
    routeTemplate: '/explore',
    pageType: 'discovery',
    title: 'Explore GitHub',
  };
  expect(ScreenContextReplySchema.safeParse({ ...envelope, context }).success).toBe(true);
  for (const patch of [
    { title: 'My private project' },
    { routeTemplate: '/alice/proj' },
    { hash: 'secret' },
    { pageType: 'private' },
  ])
    expect(
      ScreenContextReplySchema.safeParse({ ...envelope, context: { ...context, ...patch } })
        .success,
    ).toBe(false);
});
