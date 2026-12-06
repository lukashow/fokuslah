import { expect, it } from 'vitest';
import { mailboxLinkOwnerEligible, matchesMailboxLinkOwner } from '../mailbox-linking.policy';

const owner = {
  id: 'owner-id',
  email: 'owner@example.test',
  emailVerifiedAt: new Date(0),
  status: 'ACTIVE',
  role: 'USER',
  firebaseUid: 'upstream-owner',
  firebaseApprovedMethods: { 'google.com': 'google-subject' },
  passwordHash: null,
  deletionRequestedAt: null,
} as const;

const binding = {
  userId: owner.id,
  email: owner.email,
  firebaseUid: owner.firebaseUid,
  method: 'github.com',
} as const;

it('allows adding a missing method to an active verified owner with a trusted baseline', () => {
  expect(matchesMailboxLinkOwner(owner, binding)).toBe(true);
  expect(mailboxLinkOwnerEligible(owner, 'password')).toBe(true);
  expect(mailboxLinkOwnerEligible(owner, 'google.com')).toBe(false);
});

it.each([
  { role: 'ADMIN' },
  { status: 'PENDING_VERIFICATION' },
  { status: 'PENDING_DELETION' },
  { deletionRequestedAt: new Date() },
  { emailVerifiedAt: null },
  { firebaseUid: null },
  { firebaseApprovedMethods: null },
  { firebaseApprovedMethods: {} },
] as const)('rejects ineligible accounts at start and completion (%j)', (patch) => {
  const account = { ...owner, ...patch };
  expect(mailboxLinkOwnerEligible(account, binding.method)).toBe(false);
  expect(matchesMailboxLinkOwner(account, binding)).toBe(false);
});

it('refuses a stale owner binding, changed method, or existing legacy password', () => {
  expect(matchesMailboxLinkOwner({ ...owner, email: 'changed@example.test' }, binding)).toBe(
    false,
  );
  expect(matchesMailboxLinkOwner({ ...owner, id: 'different-owner' }, binding)).toBe(false);
  expect(matchesMailboxLinkOwner({ ...owner, firebaseUid: 'different-uid' }, binding)).toBe(false);
  expect(matchesMailboxLinkOwner(owner, { ...binding, method: 'google.com' })).toBe(false);
  expect(mailboxLinkOwnerEligible({ ...owner, passwordHash: 'existing-hash' }, 'password')).toBe(
    false,
  );
});
