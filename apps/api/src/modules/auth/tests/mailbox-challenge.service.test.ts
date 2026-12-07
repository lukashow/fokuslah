import { describe, expect, it, vi } from 'vitest';
import type Redis from 'ioredis';
import type { Clock } from '../../../common/clock/clock';
import type { ApiEnv } from '../../../config/env';
import type { NotificationEmailService } from '../../notifications/email.service';
import type { AuthRepository } from '../auth.repository';
import type { FirebaseBroker } from '../firebase-broker';
import { MailboxChallengeService } from '../mailbox-challenge.service';

function createService(overrides: Partial<ApiEnv>) {
  const repository = { claimMailboxLink: vi.fn(), finalizeMailboxLink: vi.fn() };
  const broker = { attachMailboxPassword: vi.fn() };
  const env = {
    FEATURE_FIREBASE_AUTH: true,
    FEATURE_FIREBASE_MAILBOX_LINKING: true,
    ...overrides,
  } as ApiEnv;
  const service = new MailboxChallengeService(
    repository as unknown as AuthRepository,
    {} as NotificationEmailService,
    {} as Clock,
    env,
    broker as unknown as FirebaseBroker,
    {} as Redis,
  );
  return { service, repository, broker };
}

describe('CR-0046 retired password setup', () => {
  it.each([
    {
      NODE_ENV: 'development',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_AUTH_PROJECT_ID: 'demo-test',
    },
    {
      NODE_ENV: 'production',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_AUTH_PROJECT_ID: 'demo-test',
    },
    { NODE_ENV: 'development', FIREBASE_AUTH_PROJECT_ID: 'hosted-qa' },
    {
      NODE_ENV: 'development',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_AUTH_PROJECT_ID: 'hosted-qa',
    },
  ] as const)('rejects confirmation before claiming or writing a credential (%j)', async (env) => {
    const { service, repository, broker } = createService(env);

    await expect(
      service.confirm({ method: 'password', confirmation: 'fixture', password: 'testPassword123' }),
    ).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
    expect(repository.claimMailboxLink).not.toHaveBeenCalled();
    expect(repository.finalizeMailboxLink).not.toHaveBeenCalled();
    expect(broker.attachMailboxPassword).not.toHaveBeenCalled();
  });
});
