import type { INestApplication } from '@nestjs/common';
import { TERMS_VERSION, type Locale } from '@fokuslah/shared';
import { hash } from 'bcrypt';
import { Clock } from '../../src/common/clock/clock';
import { AuthRepository } from '../../src/modules/auth/auth.repository';
import { AuthService } from '../../src/modules/auth/auth.service';

/** Provision an existing password account without restoring public password signup. */
export async function seedPendingPasswordAccount(
  app: INestApplication,
  input: { email: string; displayName: string; password: string; locale?: Locale },
) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Password account fixture is test-only');
  const user = await app.get(AuthRepository).createUser({
    email: input.email.toLowerCase(),
    displayName: input.displayName,
    passwordHash: await hash(input.password, 4),
    locale: input.locale,
    timezone: 'Asia/Kuala_Lumpur',
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: app.get(Clock).now(),
  });
  await app.get(AuthService).resendVerification(user.id);
  return user;
}
