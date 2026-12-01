import { randomUUID } from 'node:crypto';
import { focusSessions, userPreferences, users, type Database } from '@fokuslah/db';
import { CONSENT_VERSION } from '@fokuslah/shared';
import { DEFAULT_PREFERENCES, UserPreferencesSchema } from '@fokuslah/schemas';
import type { AuthTokenService } from '../../src/modules/auth/auth-token.service';

/** Constant generated from a synthetic 2x1 bitmap, never user/captured data. */
export const syntheticJpeg = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8s9U/5Cd3/wBdn/8AQjRRRXq5t/yMMR/jl/6UzOn8C9D/2Q==',
  'base64',
);
const defaults = UserPreferencesSchema.parse({
  ...DEFAULT_PREFERENCES,
  monitoringConsentAt: null,
  screenConsentAt: null,
  browserEnrichmentConsentAt: null,
});
const {
  locale,
  timezone,
  weekStartsOn,
  theme,
  notificationSettings,
  focusDefaults,
  monitoringDefaults,
  hydration,
  ambience,
  planning,
} = defaults;
export async function screenFixture(db: Database, tokens: AuthTokenService, now: Date) {
  const id = randomUUID(),
    authSessionId = randomUUID(),
    host = randomUUID(),
    sessionId = randomUUID();
  await db
    .insert(users)
    .values({
      id,
      email: id + '@example.test',
      passwordHash: 'not-a-password',
      role: 'USER',
      status: 'ACTIVE',
      emailVerifiedAt: now,
      displayName: 'Fixture',
      termsVersion: 'test',
      termsAcceptedAt: now,
    });
  await db
    .insert(userPreferences)
    .values({
      userId: id,
      locale,
      timezone,
      weekStartsOn,
      theme,
      notificationSettings,
      focusDefaults,
      monitoringDefaults,
      hydration,
      ambience,
      planning,
      screenConsentAt: now,
      screenConsentVersion: CONSENT_VERSION,
    });
  await db
    .insert(focusSessions)
    .values({
      id: sessionId,
      userId: id,
      name: 'private session',
      category: 'STUDY',
      intendedActivity: '[mock:irrelevant] Study algebra',
      monitoringConfig: { ...monitoringDefaults, components: ['SCREEN'] },
      timerConfig: focusDefaults,
      isMonitored: true,
      hostConnectionId: host,
      status: 'ACTIVE',
      currentPhase: 'FOCUS',
      currentCycle: 1,
      runState: 'RUNNING',
      phaseStartedAt: now,
      phasePlannedSeconds: 1500,
      phaseElapsedSeconds: 0,
      runStateChangedAt: now,
      startedAt: now,
      localDate: '2026-01-01',
    });
  const token = tokens.signAccessToken({
    id,
    authSessionId,
    role: 'USER',
    status: 'ACTIVE',
    clientType: 'WEB',
  }).accessToken;
  return { id, authSessionId, host, sessionId, token };
}
