import type { UserPreferences } from '@fokuslah/schemas';
import { TERMS_VERSION } from '@fokuslah/shared';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Database } from '../client';
import { authSessions } from '../schema/auth';
import { habits } from '../schema/tools';
import { userPreferences, users } from '../schema/users';
import { waterHabitValues } from './water-habit';

export type SeedTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export interface SeedAdmin {
  defaults: Pick<
    UserPreferences,
    | 'locale'
    | 'timezone'
    | 'weekStartsOn'
    | 'theme'
    | 'notificationSettings'
    | 'focusDefaults'
    | 'monitoringDefaults'
    | 'hydration'
    | 'ambience'
    | 'planning'
  >;
  email: string;
  password: string;
}
export interface SeedHash {
  hash: (value: string) => Promise<string>;
  verify: (value: string, hash: string) => Promise<boolean>;
}

export async function seedAdmin(
  tx: SeedTransaction,
  admin: SeedAdmin,
  hasher: SeedHash,
): Promise<void> {
  const now = new Date();
  const [initial] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, admin.email));
  if (!initial) {
    await tx
      .insert(users)
      .values({
        email: admin.email,
        passwordHash: await hasher.hash(admin.password),
        role: 'ADMIN',
        displayName: 'Admin',
        status: 'ACTIVE',
        emailVerifiedAt: now,
        onboardingCompletedAt: now,
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: now,
      })
      .onConflictDoNothing({ target: users.email });
  }
  const [account] = await tx
    .select({
      id: users.id,
      role: users.role,
      status: users.status,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, admin.email))
    .for('update');
  // Refuse to elevate an existing user's account or silently reactivate deletion.
  if (!account?.passwordHash || account.role !== 'ADMIN' || account.status !== 'ACTIVE')
    throw new Error('Seed account conflict');
  if (!(await hasher.verify(admin.password, account.passwordHash))) {
    await tx
      .update(users)
      .set({ passwordHash: await hasher.hash(admin.password) })
      .where(eq(users.id, account.id));
    await tx
      .update(authSessions)
      .set({ revokedAt: now, revokedReason: 'PASSWORD_CHANGED' })
      .where(and(eq(authSessions.userId, account.id), isNull(authSessions.revokedAt)));
  }
  const defaults = admin.defaults;
  await tx
    .insert(userPreferences)
    .values({
      userId: account.id,
      locale: defaults.locale,
      timezone: defaults.timezone,
      weekStartsOn: defaults.weekStartsOn,
      theme: defaults.theme,
      notificationSettings: defaults.notificationSettings,
      focusDefaults: defaults.focusDefaults,
      monitoringDefaults: defaults.monitoringDefaults,
      hydration: defaults.hydration,
      ambience: defaults.ambience,
      planning: defaults.planning,
    })
    .onConflictDoNothing({ target: userPreferences.userId });
  const [water] = await tx
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.userId, account.id), isNotNull(habits.hydrationAmountMl)))
    .limit(1);
  if (!water) {
    await tx.insert(habits).values({ ...waterHabitValues(), userId: account.id });
  }
}
