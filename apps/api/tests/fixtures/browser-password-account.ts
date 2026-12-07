import { createDb, habits, userPreferences, users, waterHabitValues } from '@fokuslah/db';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { TERMS_VERSION, type Locale } from '@fokuslah/shared';
import { hash } from 'bcrypt';

export async function seedBrowserPasswordAccount(
  database: string | undefined,
  input: {
    email: string;
    displayName: string;
    password: string;
    locale?: Locale;
    verified?: boolean;
  },
) {
  if (process.env.NODE_ENV === 'production' || !database)
    throw new Error('A dedicated browser test database is required');
  const url = new URL(database);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.pathname !== '/fokuslah_test' ||
    url.search ||
    url.hash ||
    !input.email.endsWith('@example.test')
  )
    throw new Error('Browser fixtures require a loopback fokuslah_test DB and a synthetic email');
  const passwordHash = await hash(input.password, 4);
  const connection = createDb(url.href);
  try {
    return await connection.db.transaction(async (tx) => {
      const now = new Date();
      const [user] = await tx
        .insert(users)
        .values({
          email: input.email,
          displayName: input.displayName,
          passwordHash,
          status: input.verified === false ? 'PENDING_VERIFICATION' : 'ACTIVE',
          emailVerifiedAt: input.verified === false ? null : now,
          termsVersion: TERMS_VERSION,
          termsAcceptedAt: now,
        })
        .returning();
      if (!user) throw new Error('Browser test user was not created');
      await tx.insert(userPreferences).values({
        userId: user.id,
        locale: input.locale ?? 'en',
        timezone: 'Asia/Kuala_Lumpur',
        notificationSettings: DEFAULT_PREFERENCES.notificationSettings,
        focusDefaults: DEFAULT_PREFERENCES.focusDefaults,
        monitoringDefaults: DEFAULT_PREFERENCES.monitoringDefaults,
        hydration: DEFAULT_PREFERENCES.hydration,
        ambience: DEFAULT_PREFERENCES.ambience,
        planning: DEFAULT_PREFERENCES.planning,
      });
      await tx.insert(habits).values({ ...waterHabitValues(), userId: user.id });
      return user.id;
    });
  } finally {
    await connection.close();
  }
}
