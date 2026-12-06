import type { FirebaseLinkMethod } from '@fokuslah/schemas';
import type { UserRow } from './auth.repository';

type LinkOwner = Pick<
  UserRow,
  | 'id'
  | 'email'
  | 'emailVerifiedAt'
  | 'status'
  | 'role'
  | 'firebaseUid'
  | 'firebaseApprovedMethods'
  | 'passwordHash'
  | 'deletionRequestedAt'
>;

/** Recheck the locked owner before starting a link or admitting a new method. */
export function mailboxLinkOwnerEligible(owner: LinkOwner, method: FirebaseLinkMethod): boolean {
  const approved = owner.firebaseApprovedMethods;
  return (
    owner.role === 'USER' &&
    owner.status === 'ACTIVE' &&
    owner.deletionRequestedAt === null &&
    owner.emailVerifiedAt !== null &&
    Boolean(owner.firebaseUid) &&
    approved !== null &&
    Object.keys(approved).length > 0 &&
    approved[method] === undefined &&
    (method !== 'password' || owner.passwordHash === null)
  );
}

export interface MailboxLinkOwnerBinding {
  userId: string;
  email: string;
  firebaseUid: string;
  method: FirebaseLinkMethod;
}

/** Only the exact verified mailbox and account originally selected can complete. */
export function matchesMailboxLinkOwner(
  owner: LinkOwner,
  binding: MailboxLinkOwnerBinding,
): boolean {
  return (
    owner.id === binding.userId &&
    owner.email === binding.email &&
    owner.firebaseUid === binding.firebaseUid &&
    mailboxLinkOwnerEligible(owner, binding.method)
  );
}
