import { randomUUID } from 'node:crypto';
import type {
  SessionMetricsSnapshot,
  StartFocusSessionInput,
  TimerConfig,
} from '@fokuslah/schemas';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import {
  BROWSER_ONLY_CONSENT_VERSION,
  CONSENT_VERSION,
  HABIT_INTERVAL_MINUTES_DEFAULT,
  NOTIFICATION_TYPE_DEFINITIONS,
  TERMS_VERSION,
  getPeriodBounds,
  type FocusSessionEventType,
  type HabitIconName,
  type MonitoringComponent,
  type NotificationType,
  type SessionCategory,
  type Weekday,
} from '@fokuslah/shared';
import { eq } from 'drizzle-orm';
import type { Database } from '../client';
import {
  aiUsage,
  androidAppRules,
  auditLogs,
  authSessionRotations,
  authSessions,
  availabilityWindows,
  calibrationProfiles,
  calendarEvents,
  companionOffers,
  dailyStats,
  dataExports,
  devices,
  distractionEvents,
  distractionTargets,
  enforcementOverrides,
  enforcementSettings,
  fixedBlocks,
  flexibleBlocks,
  flexiblePlacements,
  focusSessionEvents,
  focusSessionTasks,
  focusSessions,
  goalAchievements,
  habitCheckIns,
  habits,
  hourlyStats,
  hydrationLogs,
  notifications,
  pairingCodes,
  productivityGoals,
  pushSubscriptions,
  screenChecks,
  storedObjects,
  taskBlocks,
  tasks,
  userActionTokens,
  userPreferences,
  users,
  webAllowlistEntries,
} from '../schema';
import type { SeedTransaction } from './admin';
import { waterHabitValues } from './water-habit';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEMO_TIMEZONE = 'Asia/Kuala_Lumpur';
/** Malaysia has no daylight saving time, so a fixed offset is exact. */
const DEMO_OFFSET_MS = 8 * 60 * 60 * 1000;

export interface DemoSeedAccount {
  email: string;
  password: string;
  displayName: string;
  /** The account is a fresh, pre-onboarding user unless this is set. */
  completeOnboarding?: boolean;
  /** Delete the demo account's existing rows before generating a fresh history. */
  reset?: boolean;
  /** Fixed clock for deterministic tests. */
  now?: Date;
}

export interface DemoSeedHasher {
  hash: (value: string) => Promise<string>;
}

export interface DemoSeedResult {
  userId: string;
  startDate: string;
  endDate: string;
  counts: Record<string, number>;
}

export interface DemoWindow {
  startDate: string;
  endDate: string;
  start: Date;
  end: Date;
}

/**
 * Demo history is a Sunday-aligned window ending today (Asia/Kuala_Lumpur).
 * The earliest day is snapped backwards to a Sunday, so the seed always starts
 * on a Sunday and covers at least 30 days.
 */
export function demoWindow(now: Date): DemoWindow {
  const endDate = localDateOf(now);
  const earliest = addDays(endDate, -29);
  const startDate = startOfWeekSunday(earliest);
  return { startDate, endDate, start: dateAt(startDate, 0), end: now };
}

export class DemoSeedConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DemoSeedConflictError';
  }
}

/**
 * Seeds one demo account and a month of realistic activity. The function is
 * transactional: a failure leaves no partial demo user behind. Existing demo
 * rows are only replaced when `reset` is true.
 */
export async function seedDemoAccount(
  db: Database,
  account: DemoSeedAccount,
  hasher: DemoSeedHasher,
): Promise<DemoSeedResult> {
  const now = account.now ?? new Date();
  const window = demoWindow(now);
  const rng = createRng(`${account.email}:${window.startDate}`);
  const passwordHash = await hasher.hash(account.password);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, account.email))
      .for('update');
    if (existing && !account.reset) {
      throw new DemoSeedConflictError(
        `A user with ${account.email} already exists. Re-run with --reset to replace its demo history.`,
      );
    }
    if (existing) await tx.delete(users).where(eq(users.id, existing.id));

    const counts = createCounts();
    const userId = randomUUID();
    await seedUser(tx, { userId, account, now, window, passwordHash, counts });
    const seed = new DemoSeedBuilder(tx, { userId, now, window, rng, counts });
    await seed.run();
    return {
      userId,
      startDate: window.startDate,
      endDate: window.endDate,
      counts: { ...counts },
    };
  });
}

interface SeedUserInput {
  userId: string;
  account: DemoSeedAccount;
  now: Date;
  window: DemoWindow;
  passwordHash: string;
  counts: Counts;
}

async function seedUser(tx: SeedTransaction, input: SeedUserInput): Promise<void> {
  const { userId, account, now, window, passwordHash, counts } = input;
  const createdAt = window.start;
  const completedAt = account.completeOnboarding ? dateAt(window.startDate, 10) : null;
  const preferences = {
    ...DEFAULT_PREFERENCES,
    locale: 'en' as const,
    timezone: DEMO_TIMEZONE,
    weekStartsOn: 'SUNDAY' as const,
    theme: 'SYSTEM' as const,
    monitoringConsentAt: dateAt(window.startDate, 9, 30),
    screenConsentAt: dateAt(addDays(window.startDate, 2), 14),
    browserEnrichmentConsentAt: dateAt(addDays(window.startDate, 2), 14, 5),
    browserNudgesEnabled: true,
    leaderboardOptIn: false,
    publicDisplayName: account.displayName.length >= 3 ? account.displayName.slice(0, 24) : null,
    shareFocusStatusInRooms: false,
  };
  await tx.insert(users).values({
    id: userId,
    email: account.email,
    passwordHash,
    displayName: account.displayName,
    displayNameRequired: false,
    role: 'USER',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(createdAt.getTime() + 10 * 60 * 1000),
    userCategory: 'PROFESSIONAL',
    focusAims: ['DEEP_WORK', 'PROJECT_DELIVERY', 'HABIT_BUILDING'],
    onboardingStep: completedAt ? null : 'CATEGORY',
    onboardingCompletedAt: completedAt,
    termsVersion: TERMS_VERSION,
    termsAcceptedAt: createdAt,
    lastActiveAt: now,
    createdAt,
    updatedAt: now,
  });
  counts.users += 1;
  const preferenceRow: typeof userPreferences.$inferInsert = {
    userId,
    locale: preferences.locale,
    timezone: preferences.timezone,
    weekStartsOn: preferences.weekStartsOn,
    theme: preferences.theme,
    notificationSettings: preferences.notificationSettings,
    focusDefaults: preferences.focusDefaults,
    monitoringDefaults: preferences.monitoringDefaults,
    hydration: preferences.hydration,
    ambience: preferences.ambience,
    monitoringConsentAt: preferences.monitoringConsentAt,
    screenConsentAt: preferences.screenConsentAt,
    monitoringConsentVersion: CONSENT_VERSION,
    screenConsentVersion: CONSENT_VERSION,
    browserEnrichmentConsentAt: preferences.browserEnrichmentConsentAt,
    browserEnrichmentConsentVersion: CONSENT_VERSION,
    browserNudgesEnabled: preferences.browserNudgesEnabled,
    leaderboardOptIn: preferences.leaderboardOptIn,
    publicDisplayName: preferences.publicDisplayName,
    shareFocusStatusInRooms: preferences.shareFocusStatusInRooms,
    planning: preferences.planning,
    createdAt,
    updatedAt: now,
  };
  await tx.insert(userPreferences).values(preferenceRow);
  counts.userPreferences += 1;
}

interface Counts extends Record<string, number> {
  users: number;
  userPreferences: number;
  productivityGoals: number;
  goalAchievements: number;
  authSessions: number;
  authSessionRotations: number;
  userActionTokens: number;
  devices: number;
  pairingCodes: number;
  companionOffers: number;
  calibrationProfiles: number;
  distractionTargets: number;
  enforcementSettings: number;
  enforcementOverrides: number;
  webAllowlistEntries: number;
  androidAppRules: number;
  tasks: number;
  taskBlocks: number;
  habits: number;
  habitCheckIns: number;
  hydrationLogs: number;
  focusSessions: number;
  focusSessionEvents: number;
  focusSessionTasks: number;
  distractionEvents: number;
  screenChecks: number;
  calendarEvents: number;
  availabilityWindows: number;
  fixedBlocks: number;
  flexibleBlocks: number;
  flexiblePlacements: number;
  notifications: number;
  pushSubscriptions: number;
  aiUsage: number;
  dailyStats: number;
  hourlyStats: number;
  storedObjects: number;
  dataExports: number;
  auditLogs: number;
}

function createCounts(): Counts {
  return {
    users: 0,
    userPreferences: 0,
    productivityGoals: 0,
    goalAchievements: 0,
    authSessions: 0,
    authSessionRotations: 0,
    userActionTokens: 0,
    devices: 0,
    pairingCodes: 0,
    companionOffers: 0,
    calibrationProfiles: 0,
    distractionTargets: 0,
    enforcementSettings: 0,
    enforcementOverrides: 0,
    webAllowlistEntries: 0,
    androidAppRules: 0,
    tasks: 0,
    taskBlocks: 0,
    habits: 0,
    habitCheckIns: 0,
    hydrationLogs: 0,
    focusSessions: 0,
    focusSessionEvents: 0,
    focusSessionTasks: 0,
    distractionEvents: 0,
    screenChecks: 0,
    calendarEvents: 0,
    availabilityWindows: 0,
    fixedBlocks: 0,
    flexibleBlocks: 0,
    flexiblePlacements: 0,
    notifications: 0,
    pushSubscriptions: 0,
    aiUsage: 0,
    dailyStats: 0,
    hourlyStats: 0,
    storedObjects: 0,
    dataExports: 0,
    auditLogs: 0,
  };
}

interface BuilderInput {
  userId: string;
  now: Date;
  window: DemoWindow;
  rng: Rng;
  counts: Counts;
}

interface GeneratedSession {
  id: string;
  localDate: string;
  startedAt: Date;
  endedAt: Date;
  focusSeconds: number;
  productiveSeconds: number;
  violationSeconds: number;
  monitoredFocusSeconds: number;
  monitoredProductiveSeconds: number;
  violationCount: number;
  completed: boolean;
  taskIds: string[];
  blockLinkTaskId: string | null;
}

interface GeneratedTask {
  id: string;
  title: string;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
  createdDay: string;
}

class DemoSeedBuilder {
  private readonly tx: SeedTransaction;
  private readonly userId: string;
  private readonly now: Date;
  private readonly window: DemoWindow;
  private readonly rng: Rng;
  private readonly counts: Counts;
  private readonly days: string[];
  private readonly taskRows: GeneratedTask[] = [];
  private readonly sessions: GeneratedSession[] = [];

  constructor(tx: SeedTransaction, input: BuilderInput) {
    this.tx = tx;
    this.userId = input.userId;
    this.now = input.now;
    this.window = input.window;
    this.rng = input.rng;
    this.counts = input.counts;
    this.days = eachDate(input.window.startDate, input.window.endDate);
  }

  async run(): Promise<void> {
    await this.seedGoals();
    await this.seedEnforcement();
    const devices = await this.seedAuthAndDevices();
    const calibrationProfileId = await this.seedCalibrationProfile();
    await this.seedTasks();
    await this.seedDistractionTargets();
    await this.seedHabits();
    await this.seedCalendar();
    await this.seedSessions(calibrationProfileId);
    await this.seedTaskBlocks();
    await this.seedStatsAndAchievements();
    await this.seedNotifications(devices.androidDeviceId);
    await this.seedStorageAndAudit();
    await this.seedPairing(devices.androidDeviceId);
    await this.seedAiUsage();
  }

  private async seedGoals(): Promise<void> {
    const now = this.now;
    await this.tx.insert(productivityGoals).values([
      {
        userId: this.userId,
        period: 'DAILY',
        targetMinutes: 120,
        createdAt: this.window.start,
        updatedAt: now,
      },
      {
        userId: this.userId,
        period: 'WEEKLY',
        targetMinutes: 600,
        createdAt: this.window.start,
        updatedAt: now,
      },
      {
        userId: this.userId,
        period: 'MONTHLY',
        targetMinutes: 2400,
        createdAt: this.window.start,
        updatedAt: now,
      },
    ]);
    this.counts.productivityGoals += 3;
  }

  private async seedEnforcement(): Promise<void> {
    await this.tx.insert(enforcementSettings).values({
      userId: this.userId,
      focusModeEnabled: true,
      webStrategy: 'BLOCKLIST',
      androidFocusEnabled: false,
      dailyAccountabilityEnabled: false,
      androidDailyEnabled: false,
      suppressNotifications: true,
      createdAt: this.window.start,
      updatedAt: this.now,
    });
    await this.tx.insert(webAllowlistEntries).values(
      ['google.com', 'notion.so', 'chatgpt.com', 'github.com'].map((domain) => ({
        userId: this.userId,
        domain,
        presetId: null,
        createdAt: this.window.start,
        updatedAt: this.now,
      })),
    );
    await this.tx.insert(androidAppRules).values([
      {
        userId: this.userId,
        packageName: 'com.google.android.calendar',
        label: 'Calendar',
        allowDuringFocus: true,
        allowBeforeDailyGoal: true,
        presetId: null,
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        userId: this.userId,
        packageName: 'com.google.android.deskclock',
        label: 'Clock',
        allowDuringFocus: true,
        allowBeforeDailyGoal: true,
        presetId: null,
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        userId: this.userId,
        packageName: 'com.google.android.apps.messaging',
        label: 'Messages',
        allowDuringFocus: false,
        allowBeforeDailyGoal: false,
        presetId: null,
        createdAt: this.window.start,
        updatedAt: this.now,
      },
    ]);
    await this.tx.insert(enforcementOverrides).values(
      [12, 19, 27].map((offset, index) => {
        const day = this.days[Math.min(offset, this.days.length - 1)] ?? this.window.endDate;
        const startedAt = dateAt(day, 15 + index);
        return {
          userId: this.userId,
          kind: 'TEMPORARY_UNLOCK' as const,
          startedAt,
          endsAt: new Date(startedAt.getTime() + 15 * 60 * 1000),
          focusSessionId: null,
          deviceId: null,
          createdAt: startedAt,
        };
      }),
    );
    this.counts.enforcementSettings += 1;
    this.counts.webAllowlistEntries += 4;
    this.counts.androidAppRules += 3;
    this.counts.enforcementOverrides += 3;
  }

  private async seedAuthAndDevices(): Promise<{
    androidDeviceId: string;
    extensionDeviceId: string;
  }> {
    const now = this.now;
    const start = this.window.start;
    const webSessionId = randomUUID();
    const extensionSessionId = randomUUID();
    const androidSessionId = randomUUID();
    const revokedSessionId = randomUUID();
    const sessions = [
      {
        id: webSessionId,
        userId: this.userId,
        clientType: 'WEB' as const,
        focusSessionId: null,
        deviceId: null,
        deviceLabel: null,
        familyId: randomUUID(),
        refreshTokenHash: randomHex(32),
        firebaseAuthenticatedAt: null,
        expiresAt: new Date(now.getTime() + 30 * DAY_MS),
        lastUsedAt: now,
        revokedAt: null,
        revokedReason: null,
        ipHash: randomHex(32),
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15',
        createdAt: start,
        updatedAt: now,
      },
      {
        id: extensionSessionId,
        userId: this.userId,
        clientType: 'EXTENSION' as const,
        focusSessionId: null,
        deviceId: null,
        deviceLabel: null,
        familyId: randomUUID(),
        refreshTokenHash: randomHex(32),
        firebaseAuthenticatedAt: null,
        expiresAt: new Date(now.getTime() + 30 * DAY_MS),
        lastUsedAt: now,
        revokedAt: null,
        revokedReason: null,
        ipHash: randomHex(32),
        userAgent: 'Mozilla/5.0 Chrome/126.0.0.0',
        createdAt: dateAt(addDays(this.window.startDate, 1), 9),
        updatedAt: now,
      },
      {
        id: androidSessionId,
        userId: this.userId,
        clientType: 'ANDROID' as const,
        focusSessionId: null,
        deviceId: null,
        deviceLabel: null,
        familyId: randomUUID(),
        refreshTokenHash: randomHex(32),
        firebaseAuthenticatedAt: null,
        expiresAt: new Date(now.getTime() + 30 * DAY_MS),
        lastUsedAt: now,
        revokedAt: null,
        revokedReason: null,
        ipHash: randomHex(32),
        userAgent: 'Fokuslah/1.0.0 (Android 15; Pixel 8)',
        createdAt: dateAt(addDays(this.window.startDate, 2), 8),
        updatedAt: now,
      },
      {
        id: revokedSessionId,
        userId: this.userId,
        clientType: 'WEB' as const,
        focusSessionId: null,
        deviceId: null,
        deviceLabel: null,
        familyId: randomUUID(),
        refreshTokenHash: randomHex(32),
        firebaseAuthenticatedAt: null,
        expiresAt: new Date(now.getTime() + 30 * DAY_MS),
        lastUsedAt: dateAt(addDays(this.window.startDate, 10), 18),
        revokedAt: dateAt(addDays(this.window.startDate, 11), 9),
        revokedReason: 'LOGOUT_ALL',
        ipHash: randomHex(32),
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0',
        createdAt: dateAt(addDays(this.window.startDate, 9), 8),
        updatedAt: dateAt(addDays(this.window.startDate, 11), 9),
      },
    ];
    await this.tx.insert(authSessions).values(sessions);
    await this.tx.insert(authSessionRotations).values([
      {
        authSessionId: webSessionId,
        tokenHash: randomHex(32),
        createdAt: dateAt(addDays(this.window.startDate, 7), 12),
      },
      {
        authSessionId: webSessionId,
        tokenHash: randomHex(32),
        createdAt: dateAt(addDays(this.window.startDate, 21), 12),
      },
    ]);
    const androidDeviceId = randomUUID();
    const extensionDeviceId = randomUUID();
    await this.tx.insert(devices).values([
      {
        id: androidDeviceId,
        userId: this.userId,
        type: 'ANDROID',
        platform: 'ANDROID',
        installationId: randomUUID(),
        name: 'Pixel 8',
        appVersion: '1.0.0',
        osVersion: 'Android 15',
        fcmToken: `demo-fcm-${randomHex(16)}`,
        lastSeenAt: now,
        revokedAt: null,
        authSessionId: androidSessionId,
        capabilities: ['APP_BLOCKING', 'NOTIFICATION_SUPPRESSION'],
        createdAt: dateAt(addDays(this.window.startDate, 2), 8, 5),
        updatedAt: now,
      },
      {
        id: extensionDeviceId,
        userId: this.userId,
        type: 'BROWSER_EXTENSION',
        platform: 'CHROME',
        installationId: randomUUID(),
        name: 'Chrome on MacBook Pro',
        appVersion: '1.0.0',
        osVersion: 'macOS 14.5',
        fcmToken: null,
        lastSeenAt: now,
        revokedAt: null,
        authSessionId: extensionSessionId,
        capabilities: ['WEB_BLOCKING'],
        createdAt: dateAt(addDays(this.window.startDate, 1), 9, 10),
        updatedAt: now,
      },
    ]);
    await this.tx.insert(userActionTokens).values([
      {
        userId: this.userId,
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: randomHex(32),
        expiresAt: new Date(this.window.start.getTime() + DAY_MS),
        consumedAt: new Date(this.window.start.getTime() + 10 * 60 * 1000),
        createdAt: this.window.start,
        updatedAt: new Date(this.window.start.getTime() + 10 * 60 * 1000),
      },
      {
        userId: this.userId,
        purpose: 'PASSWORD_RESET',
        tokenHash: randomHex(32),
        expiresAt: new Date(this.window.start.getTime() + 20 * DAY_MS),
        consumedAt: dateAt(addDays(this.window.startDate, 18), 20),
        createdAt: dateAt(addDays(this.window.startDate, 18), 19),
        updatedAt: dateAt(addDays(this.window.startDate, 18), 20),
      },
    ]);
    await this.tx.insert(pushSubscriptions).values({
      userId: this.userId,
      endpoint: `https://push.example.invalid/demo-${this.userId}`,
      p256dh: 'demo-p256dh-key',
      auth: 'demo-auth-secret',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15',
      lastSuccessAt: dateAt(this.window.endDate, 7),
      failureCount: 0,
      createdAt: dateAt(addDays(this.window.startDate, 6), 9),
      updatedAt: now,
    });
    this.counts.authSessions += 4;
    this.counts.authSessionRotations += 2;
    this.counts.userActionTokens += 2;
    this.counts.devices += 2;
    this.counts.pushSubscriptions += 1;
    return { androidDeviceId, extensionDeviceId };
  }

  private async seedCalibrationProfile(): Promise<string> {
    const id = randomUUID();
    await this.tx.insert(calibrationProfiles).values({
      id,
      userId: this.userId,
      name: 'MacBook Pro webcam',
      deviceLabel: 'MacBook Pro 14-inch',
      algorithmVersion: 1,
      components: ['FACE', 'GAZE', 'HAND'],
      headBounds: {
        yawMin: -26,
        yawMax: 26,
        pitchMin: -16,
        pitchMax: 18,
        baseline: { yaw: 1.2, pitch: -0.8 },
      },
      gazeBounds: {
        TL: { x: 0.18, y: 0.2 },
        TR: { x: 0.82, y: 0.2 },
        BL: { x: 0.18, y: 0.8 },
        BR: { x: 0.82, y: 0.8 },
      },
      handSamples: {
        translation: { noise: 0.08, noiseHigh: 0.14, work: 1.9 },
        articulation: { noise: 0.11, noiseHigh: 0.18, work: 2.1 },
        quality: 'GOOD',
        fps: 30,
      },
      isDefault: true,
      lastValidatedAt: dateAt(addDays(this.window.startDate, 2), 10),
      createdAt: dateAt(addDays(this.window.startDate, 2), 9),
      updatedAt: dateAt(addDays(this.window.startDate, 2), 10),
    });
    this.counts.calibrationProfiles += 1;
    return id;
  }

  private async seedTasks(): Promise<void> {
    const titles = [
      'Finish statistics assignment',
      'Prepare client proposal',
      'Read chapter 6 of the textbook',
      'Draft weekly progress report',
      'Review pull requests',
      'Update portfolio case study',
      'Plan group presentation',
      'Write literature review',
      'Fix dashboard layout',
      'Prepare exam flashcards',
      'Refactor authentication service',
      'Practice SQL joins',
      'Outline final year project',
      'Record demo video',
      'Clean up Figma file',
      'Reply to supervisor email',
      'Study linear algebra',
      'Book dentist appointment',
      'Plan weekend hiking trip',
      'Organise course notes',
      'Write journal entry',
      'Prepare interview answers',
      'Renew library books',
      'Create budget spreadsheet',
      'Read design system docs',
      'Sketch onboarding wireframes',
      'Run accessibility audit',
      'Write monthly reflection',
      'Practice Mandarin vocabulary',
      'Plan next sprint',
      'Submit scholarship form',
      'Update CV',
      'Review lecture recording',
      'Build habit tracker prototype',
      'Schedule study group',
      'Fix broken links',
      'Write API documentation',
      'Test calendar drag and drop',
      'Prepare slides for standup',
      'Declutter downloads folder',
    ];
    const rows: (typeof tasks.$inferInsert)[] = [];
    for (const [index, title] of titles.entries()) {
      const createdDay = addDays(this.window.startDate, Math.floor(index / 2));
      const dueDay = addDays(createdDay, this.rng.int(2, 14));
      const status: GeneratedTask['status'] = this.rng.chance(0.42)
        ? 'DONE'
        : this.rng.chance(0.4)
          ? 'IN_PROGRESS'
          : 'TODO';
      const completedAt =
        status === 'DONE'
          ? new Date(
              Math.min(
                this.now.getTime(),
                dateAt(dueDay <= this.window.endDate ? dueDay : this.window.endDate, 18).getTime(),
              ),
            )
          : null;
      const id = randomUUID();
      this.taskRows.push({ id, title, status, createdDay });
      rows.push({
        id,
        userId: this.userId,
        title,
        notes: this.rng.chance(0.3) ? `Demo notes for ${title.toLowerCase()}.` : null,
        status,
        priority: this.rng.pick(['LOW', 'MEDIUM', 'MEDIUM', 'HIGH'] as const),
        dueDate: dueDay <= this.window.endDate ? dueDay : null,
        sortOrder: (index + 1) * 1000,
        completedAt,
        source: 'USER',
        estimatedMinutes: this.rng.pick([15, 30, 45, 60, 90, 120]),
        createdInSessionId: null,
        productiveSecondsTotal:
          status === 'DONE'
            ? this.rng.int(1200, 7200)
            : this.rng.chance(0.6)
              ? this.rng.int(300, 3600)
              : 0,
        createdAt: dateAt(createdDay, 8, 30) > this.now ? this.now : dateAt(createdDay, 8, 30),
        updatedAt: this.now,
      });
    }
    await this.tx.insert(tasks).values(rows);
    this.counts.tasks += rows.length;
  }

  private async seedDistractionTargets(): Promise<void> {
    const domains = [
      ['youtube.com', 'VIDEO_STREAMING'],
      ['instagram.com', 'SOCIAL_MEDIA'],
      ['x.com', 'SOCIAL_MEDIA'],
      ['reddit.com', 'NEWS'],
      ['store.steampowered.com', 'GAMING'],
      ['shopee.com.my', 'SHOPPING'],
    ] as const;
    const apps = [
      ['Steam', 'GAMING'],
      ['Discord', 'MESSAGING'],
      ['TikTok', 'SOCIAL_MEDIA'],
    ] as const;
    const createdAt = dateAt(addDays(this.window.startDate, 1), 8);
    await this.tx.insert(distractionTargets).values([
      ...domains.map(([value, category]) => ({
        userId: this.userId,
        type: 'DOMAIN' as const,
        value,
        category,
        presetId: null,
        blockInFocusMode: true,
        blockUntilDailyGoal: category === 'SOCIAL_MEDIA',
        createdAt,
        updatedAt: createdAt,
      })),
      ...apps.map(([value, category]) => ({
        userId: this.userId,
        type: 'APP_NAME' as const,
        value,
        category,
        presetId: null,
        blockInFocusMode: true,
        blockUntilDailyGoal: false,
        createdAt,
        updatedAt: createdAt,
      })),
    ]);
    this.counts.distractionTargets += domains.length + apps.length;
  }

  private async seedHabits(): Promise<void> {
    const habitRows: (typeof habits.$inferInsert)[] = [];
    const water = waterHabitValues();
    const waterId = randomUUID();
    habitRows.push({
      ...water,
      id: waterId,
      userId: this.userId,
      createdAt: this.window.start,
      updatedAt: this.now,
    });
    const extras: {
      name: string;
      icon: HabitIconName;
      frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
      timesPerWeek?: number;
      timesPerMonth?: number;
      mode: 'TIME_OF_DAY' | 'INTERVAL';
      reminderTimes: string[];
      intervalMinutes?: number;
      activeFrom?: string;
      activeTo?: string;
      dailyTarget: number;
    }[] = [
      {
        name: 'Morning stretch',
        icon: 'flame',
        frequency: 'DAILY',
        mode: 'TIME_OF_DAY',
        reminderTimes: ['07:30'],
        dailyTarget: 1,
      },
      {
        name: 'Read 20 pages',
        icon: 'eye',
        frequency: 'DAILY',
        mode: 'TIME_OF_DAY',
        reminderTimes: ['21:00'],
        dailyTarget: 1,
      },
      {
        name: 'Exercise',
        icon: 'target',
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        mode: 'TIME_OF_DAY',
        reminderTimes: [],
        dailyTarget: 1,
      },
      {
        name: 'Deep clean',
        icon: 'home',
        frequency: 'MONTHLY',
        timesPerMonth: 2,
        mode: 'TIME_OF_DAY',
        reminderTimes: [],
        dailyTarget: 1,
      },
      {
        name: 'Focus breathing',
        icon: 'sparkles',
        frequency: 'DAILY',
        mode: 'INTERVAL',
        reminderTimes: [],
        intervalMinutes: HABIT_INTERVAL_MINUTES_DEFAULT,
        activeFrom: '09:00',
        activeTo: '18:00',
        dailyTarget: 3,
      },
    ];
    const extraIds: { id: string; habit: (typeof extras)[number] }[] = [];
    for (const habit of extras) {
      const id = randomUUID();
      extraIds.push({ id, habit });
      habitRows.push({
        id,
        userId: this.userId,
        name: habit.name,
        description: '',
        icon: habit.icon,
        frequency: habit.frequency,
        timesPerWeek: habit.frequency === 'WEEKLY' ? habit.timesPerWeek : null,
        timesPerMonth: habit.frequency === 'MONTHLY' ? habit.timesPerMonth : null,
        scheduleMode: habit.mode,
        reminderTimes: habit.reminderTimes,
        intervalMinutes: habit.mode === 'INTERVAL' ? habit.intervalMinutes : null,
        activeFrom: habit.mode === 'INTERVAL' ? habit.activeFrom : null,
        activeTo: habit.mode === 'INTERVAL' ? habit.activeTo : null,
        dailyTarget: habit.dailyTarget,
        remindersEnabled: habit.frequency === 'DAILY',
        hydrationAmountMl: null,
        archivedAt: null,
        createdAt: this.window.start,
        updatedAt: this.now,
      });
    }
    await this.tx.insert(habits).values(habitRows);
    this.counts.habits += habitRows.length;

    const checkIns: (typeof habitCheckIns.$inferInsert)[] = [];
    const hydration: (typeof hydrationLogs.$inferInsert)[] = [];
    const allHabits = [
      {
        id: waterId,
        frequency: 'DAILY' as const,
        dailyTarget: water.dailyTarget,
        water: true,
      },
      ...extraIds.map((entry) => ({
        id: entry.id,
        frequency: entry.habit.frequency,
        dailyTarget: entry.habit.dailyTarget,
        water: false,
      })),
    ];
    for (const habit of allHabits) {
      const createdDay = addDays(this.window.startDate, this.rng.int(0, 3));
      for (const day of this.days) {
        if (day < createdDay) continue;
        if (habit.frequency === 'DAILY' && !this.rng.chance(habit.water ? 0.9 : 0.78)) continue;
        if (habit.frequency === 'WEEKLY') {
          const weekday = weekdayOf(day);
          if (![1, 3, 5].includes(weekday) || !this.rng.chance(0.82)) continue;
        }
        if (habit.frequency === 'MONTHLY') {
          const dayOfMonth = Number(day.slice(8, 10));
          if (dayOfMonth !== 1 && dayOfMonth !== 15) continue;
          if (!this.rng.chance(0.9)) continue;
        }
        const dailyTarget = habit.dailyTarget ?? 1;
        const target = habit.water ? this.rng.int(4, Math.min(10, dailyTarget)) : dailyTarget;
        for (let sequence = 1; sequence <= target; sequence += 1) {
          const hour = habit.water ? 8 + sequence : this.rng.int(7, 21);
          const loggedAt = dateAt(day, Math.min(23, hour), this.rng.int(0, 59));
          if (loggedAt > this.now) continue;
          const checkInId = randomUUID();
          checkIns.push({
            id: checkInId,
            habitId: habit.id,
            localDate: day,
            sequence,
            loggedAt,
            clientRequestId: null,
            createdAt: loggedAt,
            updatedAt: loggedAt,
          });
          if (habit.water) {
            hydration.push({
              id: randomUUID(),
              userId: this.userId,
              habitCheckInId: checkInId,
              loggedAt,
              localDate: day,
              amountMl: this.rng.pick([200, 250, 250, 300, 500]),
              createdAt: loggedAt,
            });
          }
        }
      }
    }
    if (checkIns.length > 0) await this.tx.insert(habitCheckIns).values(checkIns);
    if (hydration.length > 0) await this.tx.insert(hydrationLogs).values(hydration);
    this.counts.habitCheckIns += checkIns.length;
    this.counts.hydrationLogs += hydration.length;
  }

  private async seedCalendar(): Promise<void> {
    await this.tx.insert(availabilityWindows).values(
      ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].flatMap(
        (weekday) => [
          {
            userId: this.userId,
            weekday: weekday as Weekday,
            startTime: '08:00:00',
            endTime: '12:00:00',
            isPreferred: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].includes(weekday),
            effectiveFrom: this.window.startDate,
            effectiveTo: null,
            createdAt: this.window.start,
            updatedAt: this.now,
          },
          {
            userId: this.userId,
            weekday: weekday as Weekday,
            startTime: '13:00:00',
            endTime: '18:00:00',
            isPreferred: false,
            effectiveFrom: this.window.startDate,
            effectiveTo: null,
            createdAt: this.window.start,
            updatedAt: this.now,
          },
        ],
      ),
    );
    await this.tx.insert(fixedBlocks).values([
      {
        userId: this.userId,
        title: 'Lunch',
        category: 'MEAL',
        weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
        startTime: '12:00:00',
        endTime: '13:00:00',
        effectiveFrom: this.window.startDate,
        effectiveTo: null,
        color: '#f59e0b',
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        userId: this.userId,
        title: 'Commute',
        category: 'COMMUTE',
        weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        startTime: '08:00:00',
        endTime: '09:00:00',
        effectiveFrom: this.window.startDate,
        effectiveTo: null,
        color: '#64748b',
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        userId: this.userId,
        title: 'Class',
        category: 'CLASS',
        weekdays: ['MONDAY', 'WEDNESDAY'],
        startTime: '10:00:00',
        endTime: '12:00:00',
        effectiveFrom: this.window.startDate,
        effectiveTo: null,
        color: '#3b82f6',
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        userId: this.userId,
        title: 'Gym',
        category: 'OTHER',
        weekdays: ['TUESDAY', 'THURSDAY'],
        startTime: '18:00:00',
        endTime: '19:00:00',
        effectiveFrom: this.window.startDate,
        effectiveTo: null,
        color: '#10b981',
        createdAt: this.window.start,
        updatedAt: this.now,
      },
    ]);
    const flexibleRows: (typeof flexibleBlocks.$inferInsert)[] = [
      {
        id: randomUUID(),
        userId: this.userId,
        title: 'Exercise',
        category: 'EXERCISE',
        durationMinutes: 60,
        timesPerWeek: 3,
        allowedWeekdays: ['MONDAY', 'WEDNESDAY', 'FRIDAY'],
        windowStart: '18:00:00',
        windowEnd: '21:00:00',
        color: '#22c55e',
        isActive: true,
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        id: randomUUID(),
        userId: this.userId,
        title: 'Reading',
        category: 'REST',
        durationMinutes: 30,
        timesPerWeek: 5,
        allowedWeekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        windowStart: '20:00:00',
        windowEnd: '22:00:00',
        color: '#8b5cf6',
        isActive: true,
        createdAt: this.window.start,
        updatedAt: this.now,
      },
      {
        id: randomUUID(),
        userId: this.userId,
        title: 'Social time',
        category: 'SOCIAL',
        durationMinutes: 120,
        timesPerWeek: 2,
        allowedWeekdays: ['SATURDAY', 'SUNDAY'],
        windowStart: '14:00:00',
        windowEnd: '20:00:00',
        color: '#ec4899',
        isActive: true,
        createdAt: this.window.start,
        updatedAt: this.now,
      },
    ];
    await this.tx.insert(flexibleBlocks).values(flexibleRows);
    const placements: (typeof flexiblePlacements.$inferInsert)[] = [];
    for (const row of flexibleRows) {
      if (!row.id) continue;
      let weekStart = startOfWeekSunday(this.window.startDate);
      while (weekStart <= this.window.endDate) {
        const allowed = row.allowedWeekdays ?? [];
        for (let occurrence = 1; occurrence <= (row.timesPerWeek ?? 0); occurrence += 1) {
          const weekday = allowed[(occurrence - 1) % Math.max(1, allowed.length)];
          if (!weekday) continue;
          const day = addDays(weekStart, weekdayIndex(weekday));
          if (day > this.window.endDate) continue;
          const startHour = Number((row.windowStart ?? '08:00').slice(0, 2));
          const startsAt = dateAt(
            day,
            startHour + Math.floor((occurrence - 1) / 2),
            ((occurrence - 1) % 2) * 30,
          );
          const endsAt = new Date(startsAt.getTime() + row.durationMinutes * 60 * 1000);
          if (endsAt > this.now) continue;
          placements.push({
            userId: this.userId,
            flexibleBlockId: row.id,
            weekStart,
            occurrence,
            startsAt,
            endsAt,
            placedBy: occurrence % 3 === 0 ? 'USER' : 'AUTO',
            createdAt:
              weekStart === startOfWeekSunday(this.window.startDate)
                ? this.window.start
                : dateAt(weekStart, 7),
            updatedAt: this.now,
          });
        }
        weekStart = addDays(weekStart, 7);
      }
    }
    if (placements.length > 0) await this.tx.insert(flexiblePlacements).values(placements);
    const eventTemplates = [
      ['Statistics lecture', 2, 0, 2, 'CLASS', '#3b82f6'],
      ['Project stand-up', 3, 10, 1, 'WORK', '#0ea5e9'],
      ['Study group', 4, 14, 2, 'STUDY', '#8b5cf6'],
      ['Dentist appointment', 6, 15, 1, 'HEALTH', '#ef4444'],
      ['Family dinner', 7, 19, 2, 'PERSONAL', '#f97316'],
      ['Gym session', 8, 18, 1, 'HEALTH', '#10b981'],
      ['Client call', 10, 11, 1, 'WORK', '#0284c7'],
      ['Movie night', 12, 20, 2, 'PERSONAL', '#ec4899'],
      ['Scholarship deadline', 15, 0, 0, 'DEADLINE', '#dc2626'],
      ['Library visit', 18, 15, 2, 'STUDY', '#6366f1'],
      ['Volunteer session', 21, 9, 3, 'PERSONAL', '#14b8a6'],
      ['Final exam', 24, 9, 3, 'EXAM', '#b91c1c'],
      ['Team retro', 27, 16, 1, 'WORK', '#0ea5e9'],
      ['Birthday dinner', 30, 19, 3, 'PERSONAL', '#f43f5e'],
    ] as const;
    const calendarRows: (typeof calendarEvents.$inferInsert)[] = [];
    for (const [title, offset, hour, duration, tag, color] of eventTemplates) {
      const day = addDays(this.window.startDate, offset);
      if (day > this.window.endDate) continue;
      const allDay = duration === 0;
      const startsAt = dateAt(day, hour);
      if (startsAt > this.now) continue;
      const endsAt = allDay
        ? new Date(startsAt.getTime() + DAY_MS)
        : new Date(startsAt.getTime() + duration * 60 * 60 * 1000);
      calendarRows.push({
        userId: this.userId,
        title,
        description: `${tag} · demo calendar event`,
        startsAt,
        endsAt,
        allDay,
        isCountdown: title.includes('deadline') || title.includes('exam'),
        isBusy: !allDay,
        color,
        createdAt: new Date(startsAt.getTime() - DAY_MS),
        updatedAt: this.now,
      });
    }
    if (calendarRows.length > 0) await this.tx.insert(calendarEvents).values(calendarRows);
    this.counts.availabilityWindows += 14;
    this.counts.fixedBlocks += 4;
    this.counts.flexibleBlocks += flexibleRows.length;
    this.counts.flexiblePlacements += placements.length;
    this.counts.calendarEvents += calendarRows.length;
  }

  private async seedSessions(calibrationProfileId: string): Promise<void> {
    const sessionRows: (typeof focusSessions.$inferInsert)[] = [];
    const eventRows: (typeof focusSessionEvents.$inferInsert)[] = [];
    const selectedTaskRows: (typeof focusSessionTasks.$inferInsert)[] = [];
    const distractionRows: (typeof distractionEvents.$inferInsert)[] = [];
    const screenRows: (typeof screenChecks.$inferInsert)[] = [];
    const candidateTasks = this.taskRows.filter((task) => task.status !== 'DONE');
    const allTasks = candidateTasks.length >= 3 ? candidateTasks : this.taskRows;
    const sessionNames = [
      'Deep work',
      'Study session',
      'Project sprint',
      'Reading block',
      'Assignment focus',
      'Admin catch-up',
      'Revision session',
      'Writing sprint',
    ];
    const activities = [
      'Reviewing lecture notes and solving practice questions',
      'Writing the project proposal and editing the outline',
      'Reading research papers and taking notes',
      'Working through the assignment specification',
      'Building the dashboard and fixing layout issues',
    ];
    for (const day of this.days) {
      const weekday = weekdayOf(day);
      const desired =
        weekday === 0
          ? this.rng.int(0, 1)
          : weekday === 6
            ? this.rng.int(1, 3)
            : this.rng.int(2, 4);
      const hourPool =
        weekday === 0 || weekday === 6
          ? [10, 11, 14, 15, 18, 19, 20]
          : [8, 9, 10, 11, 13, 14, 15, 16, 18, 19, 20];
      const starts = shuffle(this.rng, hourPool)
        .slice(0, desired)
        .map((hour) => dateAt(day, hour, this.rng.pick([0, 15, 30, 45])))
        .filter((start) => start <= this.now)
        .sort((left, right) => left.getTime() - right.getTime());
      let previousEnd: Date | null = null;
      for (const startedAt of starts) {
        if (previousEnd && startedAt.getTime() < previousEnd.getTime() + 15 * 60 * 1000) continue;
        const generated = this.buildSession({
          day,
          startedAt,
          calibrationProfileId,
          sessionNames,
          activities,
          allTasks,
          sessionRows,
          eventRows,
          selectedTaskRows,
          distractionRows,
          screenRows,
        });
        if (!generated) continue;
        previousEnd = generated.endedAt;
        this.sessions.push(generated);
      }
    }
    if (sessionRows.length > 0) await this.tx.insert(focusSessions).values(sessionRows);
    if (eventRows.length > 0) await this.tx.insert(focusSessionEvents).values(eventRows);
    if (selectedTaskRows.length > 0)
      await this.tx.insert(focusSessionTasks).values(selectedTaskRows);
    if (distractionRows.length > 0) await this.tx.insert(distractionEvents).values(distractionRows);
    if (screenRows.length > 0) await this.tx.insert(screenChecks).values(screenRows);
    this.counts.focusSessions += sessionRows.length;
    this.counts.focusSessionEvents += eventRows.length;
    this.counts.focusSessionTasks += selectedTaskRows.length;
    this.counts.distractionEvents += distractionRows.length;
    this.counts.screenChecks += screenRows.length;
  }

  private buildSession(input: {
    day: string;
    startedAt: Date;
    calibrationProfileId: string;
    sessionNames: string[];
    activities: string[];
    allTasks: GeneratedTask[];
    sessionRows: (typeof focusSessions.$inferInsert)[];
    eventRows: (typeof focusSessionEvents.$inferInsert)[];
    selectedTaskRows: (typeof focusSessionTasks.$inferInsert)[];
    distractionRows: (typeof distractionEvents.$inferInsert)[];
    screenRows: (typeof screenChecks.$inferInsert)[];
  }): GeneratedSession | null {
    const { day, startedAt, calibrationProfileId, activities, allTasks } = input;
    const preset = this.rng.pick(['CLASSIC', 'EXTENDED', null] as const);
    const basic =
      preset === 'EXTENDED'
        ? {
            focusMinutes: 50,
            shortBreakMinutes: 10,
            longBreakMinutes: 30,
            cyclesBeforeLongBreak: 2,
          }
        : preset === 'CLASSIC'
          ? {
              focusMinutes: 25,
              shortBreakMinutes: 5,
              longBreakMinutes: 15,
              cyclesBeforeLongBreak: 4,
            }
          : {
              focusMinutes: this.rng.pick([20, 30, 45]),
              shortBreakMinutes: 5,
              longBreakMinutes: this.rng.pick([15, 20]),
              cyclesBeforeLongBreak: this.rng.pick([3, 4]),
            };
    const plannedCycles = this.rng.int(1, preset === 'EXTENDED' ? 2 : 3);
    const timerConfig: TimerConfig = {
      preset,
      ...basic,
      plannedCycles,
      autoStartBreaks: true,
      autoStartFocus: false,
    };
    const completed = this.rng.chance(0.8);
    const plannedFocusSeconds = basic.focusMinutes * 60 * plannedCycles;
    const completion = completed ? 1 : this.rng.next() * 0.45 + 0.35;
    const focusSeconds = Math.max(60, Math.round(plannedFocusSeconds * completion));

    const components: MonitoringComponent[] = this.rng.chance(0.68)
      ? sampleComponents(this.rng)
      : [];
    const monitored = components.length > 0;
    const selectedTasks = pickTasks(this.rng, allTasks, this.rng.int(1, 3));
    const taskIds = selectedTasks.map((task) => task.id);
    const currentTaskId = taskIds[0] ?? null;

    const breakSeconds = completed ? (plannedCycles - 1) * basic.shortBreakMinutes * 60 : 0;
    const pausedSeconds = this.rng.chance(0.28) ? this.rng.int(30, 420) : 0;
    const totalSeconds = focusSeconds + breakSeconds + pausedSeconds;
    const endedAt = new Date(startedAt.getTime() + totalSeconds * 1000);
    if (endedAt > this.now) return null;

    const distraction = this.buildDistractionRows({
      startedAt,
      focusSeconds,
      components,
      sessionId: '',
      userId: this.userId,
      rows: input.distractionRows,
    });
    const violationSeconds = Math.min(
      focusSeconds,
      distraction.rows.reduce(
        (total, row) =>
          total +
          (row.kind === 'VIOLATION' && row.endedAt
            ? Math.max(0, Math.floor((row.endedAt.getTime() - row.startedAt.getTime()) / 1000))
            : 0),
        0,
      ),
    );
    const productiveSeconds = Math.max(0, focusSeconds - violationSeconds);
    const sessionId = randomUUID();
    distraction.assignSession(sessionId);
    const perTask = splitTaskTime(selectedTasks, focusSeconds, productiveSeconds);
    for (const entry of perTask) {
      input.selectedTaskRows.push({
        sessionId,
        taskId: entry.taskId,
        taskTitleSnapshot: entry.title,
        addedAt: startedAt,
        removedAt: null,
        focusSeconds: entry.focusSeconds,
        productiveSeconds: entry.productiveSeconds,
        createdAt: startedAt,
        updatedAt: endedAt,
      });
    }
    const status = completed ? 'COMPLETED' : 'ABORTED';
    const endReason = completed
      ? 'PLANNED_CYCLES_DONE'
      : this.rng.pick(['USER_STOPPED', 'ABANDONED'] as const);
    const intendedActivity = components.includes('SCREEN')
      ? this.rng.pick(activities)
      : this.rng.chance(0.5)
        ? this.rng.pick(activities)
        : null;
    const monitoringConfig: StartFocusSessionInput['monitoringConfig'] = {
      ...DEFAULT_PREFERENCES.monitoringDefaults,
      components,
      ...(components.includes('SCREEN')
        ? { browserOnlyConsentVersion: BROWSER_ONLY_CONSENT_VERSION }
        : {}),
    };
    const metrics: SessionMetricsSnapshot = {
      totalSeconds,
      plannedFocusSeconds,
      focusSeconds,
      breakSeconds,
      pausedSeconds,
      violationSeconds,
      productiveSeconds,
      productivityPercent:
        focusSeconds > 0 ? Math.round((productiveSeconds / focusSeconds) * 1000) / 10 : null,
      violationCount: distraction.violationCount,
      recoveryCount: distraction.recoveryCount,
      interceptCount: distraction.interceptCount,
      timeToFirstViolationSeconds: distraction.timeToFirstViolationSeconds,
      perTask: perTask.map((entry) => ({
        taskId: entry.taskId,
        focusSeconds: entry.focusSeconds,
        productiveSeconds: entry.productiveSeconds,
      })),
    };
    input.sessionRows.push({
      id: sessionId,
      userId: this.userId,
      name: this.rng.pick(input.sessionNames),
      category: this.rng.pick(['STUDY', 'WORK', 'PERSONAL_PROJECT'] as const) as SessionCategory,
      intendedActivity,
      timerConfig,
      monitoringConfig,
      isMonitored: monitored,
      calibrationProfileId:
        components.includes('FACE') || components.includes('GAZE') || components.includes('HAND')
          ? calibrationProfileId
          : null,
      currentTaskId,
      taskBlockId: null,
      status,
      currentPhase: 'FOCUS',
      currentCycle: completed
        ? plannedCycles
        : Math.max(1, Math.min(plannedCycles, Math.ceil(focusSeconds / (basic.focusMinutes * 60)))),
      runState: 'RUNNING',
      pauseReason: null,
      phaseStartedAt: new Date(
        endedAt.getTime() - Math.min(focusSeconds, basic.focusMinutes * 60) * 1000,
      ),
      phasePlannedSeconds: basic.focusMinutes * 60,
      phaseElapsedSeconds: Math.min(focusSeconds, basic.focusMinutes * 60),
      runStateChangedAt: startedAt,
      hostConnectionId: null,
      lastHeartbeatAt: endedAt,
      startedAt,
      endedAt,
      endReason,
      abortReasonText: completed
        ? null
        : this.rng.pick(['Got distracted', 'Needed a break', 'Unexpected interruption']),
      metrics,
      localDate: day,
      hadOverride: this.rng.chance(0.08),
      createdAt: startedAt,
      updatedAt: endedAt,
    });
    const events = this.buildEvents({
      sessionId,
      startedAt,
      endedAt,
      taskIds,
      currentTaskId,
      endReason,
      timerConfig,
      pausedSeconds,
    });
    input.eventRows.push(...events);
    if (components.includes('SCREEN')) {
      input.screenRows.push(
        ...this.buildScreenChecks(sessionId, startedAt, endedAt, distraction.violationStarts),
      );
    }
    return {
      id: sessionId,
      localDate: day,
      startedAt,
      endedAt,
      focusSeconds,
      productiveSeconds,
      violationSeconds,
      monitoredFocusSeconds: monitored ? focusSeconds : 0,
      monitoredProductiveSeconds: monitored ? productiveSeconds : 0,
      violationCount: distraction.violationCount,
      completed,
      taskIds,
      blockLinkTaskId: taskIds[0] ?? null,
    };
  }

  private buildDistractionRows(input: {
    startedAt: Date;
    focusSeconds: number;
    components: MonitoringComponent[];
    sessionId: string;
    userId: string;
    rows: (typeof distractionEvents.$inferInsert)[];
  }): {
    assignSession: (sessionId: string) => void;
    violationCount: number;
    recoveryCount: number;
    interceptCount: number;
    timeToFirstViolationSeconds: number | null;
    violationStarts: Date[];
    rows: (typeof distractionEvents.$inferInsert)[];
  } {
    const { startedAt, focusSeconds, components, userId } = input;
    const generated: (typeof distractionEvents.$inferInsert)[] = [];
    const violationStarts: Date[] = [];
    const sessionEnd = startedAt.getTime() + focusSeconds * 1000;
    const violations = components.length === 0 ? 0 : this.rng.int(0, 2);
    let recoveryCount = 0;
    for (let index = 0; index < violations; index += 1) {
      const offset = this.rng.int(60, Math.max(90, focusSeconds - 120));
      const start = new Date(startedAt.getTime() + offset * 1000);
      if (start.getTime() >= sessionEnd) continue;
      const duration = this.rng.int(5, 60);
      const end = new Date(Math.min(sessionEnd, start.getTime() + duration * 1000));
      const source =
        this.rng.pick(components) === 'SCREEN'
          ? 'SCREEN_IRRELEVANT'
          : this.rng.pick([
              'FACE_ABSENT',
              'HEAD_OUT_OF_RANGE',
              'GAZE_OUT_OF_RANGE',
              'HAND_IDLE',
              'PHONE_IN_HAND',
            ] as const);
      const screen = source === 'SCREEN_IRRELEVANT';
      const endReason = this.rng.chance(0.75) ? 'RECOVERED' : 'ACKNOWLEDGED';
      if (endReason === 'RECOVERED') recoveryCount += 1;
      violationStarts.push(start);
      generated.push({
        id: randomUUID(),
        sessionId: '',
        userId,
        kind: 'VIOLATION',
        source,
        startedAt: start,
        endedAt: end,
        endReason,
        category: screen
          ? this.rng.pick(['SOCIAL_MEDIA', 'VIDEO_STREAMING', 'NEWS', 'OTHER'] as const)
          : null,
        target: screen ? this.rng.pick(['youtube.com', 'instagram.com', 'reddit.com']) : null,
        platform: screen ? 'WEB' : null,
        createdAt: start,
      });
    }
    const intercepts = components.includes('SCREEN') ? this.rng.int(0, 2) : 0;
    for (let index = 0; index < intercepts; index += 1) {
      const start = new Date(
        startedAt.getTime() + this.rng.int(60, Math.max(90, focusSeconds - 60)) * 1000,
      );
      if (start.getTime() >= sessionEnd) continue;
      generated.push({
        id: randomUUID(),
        sessionId: '',
        userId,
        kind: 'INTERCEPT',
        source: this.rng.pick(['DISTRACTING_SITE', 'BLOCKED_SITE'] as const),
        startedAt: start,
        endedAt: start,
        endReason: 'ACKNOWLEDGED',
        category: this.rng.pick(['SOCIAL_MEDIA', 'VIDEO_STREAMING', 'SHOPPING'] as const),
        target: this.rng.pick(['instagram.com', 'youtube.com', 'shopee.com.my']),
        platform: 'WEB',
        createdAt: start,
      });
    }
    input.rows.push(...generated);
    return {
      assignSession: (sessionId: string) => {
        for (const row of generated) row.sessionId = sessionId;
      },
      violationCount: generated.filter((row) => row.kind === 'VIOLATION').length,
      recoveryCount,
      interceptCount: generated.filter((row) => row.kind === 'INTERCEPT').length,
      timeToFirstViolationSeconds:
        violationStarts.length > 0
          ? Math.min(
              ...violationStarts.map((start) =>
                Math.max(0, Math.floor((start.getTime() - startedAt.getTime()) / 1000)),
              ),
            )
          : null,
      violationStarts,
      rows: generated,
    };
  }

  private buildEvents(input: {
    sessionId: string;
    startedAt: Date;
    endedAt: Date;
    taskIds: string[];
    currentTaskId: string | null;
    endReason: string;
    timerConfig: TimerConfig;
    pausedSeconds: number;
  }): (typeof focusSessionEvents.$inferInsert)[] {
    const { sessionId, startedAt, endedAt, taskIds, currentTaskId, endReason, timerConfig } = input;
    const events: (typeof focusSessionEvents.$inferInsert)[] = [];
    const push = (type: FocusSessionEventType, occurredAt: Date, payload: unknown) => {
      events.push({
        sessionId,
        type,
        occurredAt,
        payload: payload as (typeof focusSessionEvents.$inferInsert)['payload'],
        createdAt: occurredAt,
      });
    };
    push('STARTED', startedAt, { taskIds, currentTaskId });
    const cycleSeconds = timerConfig.focusMinutes * 60;
    for (let cycle = 1; cycle <= timerConfig.plannedCycles; cycle += 1) {
      const at = new Date(startedAt.getTime() + (cycle - 1) * cycleSeconds * 1000);
      if (at >= endedAt) break;
      push('PHASE_STARTED', at, { phase: 'FOCUS', cycle });
    }
    if (input.pausedSeconds > 0) {
      const pauseAt = new Date(startedAt.getTime() + Math.max(60, cycleSeconds - 60) * 1000);
      if (pauseAt < endedAt) {
        push('PAUSED', pauseAt, { pauseReason: 'USER' });
        const resumeAt = new Date(
          Math.min(endedAt.getTime(), pauseAt.getTime() + input.pausedSeconds * 1000),
        );
        if (resumeAt < endedAt) push('RESUMED', resumeAt, {});
      }
    }
    if (this.rng.chance(0.15)) {
      const at = new Date(startedAt.getTime() + Math.max(60, cycleSeconds) * 1000);
      if (at < endedAt) push('PHASE_EXTENDED', at, { minutes: 5 });
    }
    push('ENDED', endedAt, { endReason });
    return events;
  }

  private buildScreenChecks(
    sessionId: string,
    startedAt: Date,
    endedAt: Date,
    violationStarts: Date[],
  ): (typeof screenChecks.$inferInsert)[] {
    const rows: (typeof screenChecks.$inferInsert)[] = [];
    let at = startedAt.getTime() + 5 * 60 * 1000;
    while (at < endedAt.getTime() - 60 * 1000) {
      const checkedAt = new Date(at);
      const inViolation = violationStarts.some(
        (start) => Math.abs(start.getTime() - checkedAt.getTime()) <= 10 * 60 * 1000,
      );
      const roll = this.rng.next();
      const relevance = inViolation
        ? 'IRRELEVANT'
        : roll < 0.78
          ? 'RELEVANT'
          : roll < 0.93
            ? 'IRRELEVANT'
            : 'UNCERTAIN';
      rows.push({
        sessionId,
        userId: this.userId,
        checkedAt,
        relevance,
        category:
          relevance === 'IRRELEVANT'
            ? this.rng.pick(['SOCIAL_MEDIA', 'VIDEO_STREAMING', 'NEWS', 'ENTERTAINMENT'] as const)
            : null,
        confidence:
          relevance === 'RELEVANT'
            ? 0.8 + this.rng.next() * 0.19
            : relevance === 'IRRELEVANT'
              ? 0.7 + this.rng.next() * 0.25
              : 0.4 + this.rng.next() * 0.25,
        reasonCode:
          relevance === 'RELEVANT'
            ? 'MATCHES_ACTIVITY'
            : relevance === 'IRRELEVANT'
              ? this.rng.pick([
                  'DISTRACTION_TARGET_VISIBLE',
                  'ENTERTAINMENT_CONTENT',
                  'SOCIAL_FEED',
                  'UNRELATED_DOCUMENT',
                ] as const)
              : 'AMBIGUOUS',
        latencyMs: this.rng.int(180, 1400),
        provider: 'mock',
        model: 'mock-screen-v1',
        createdAt: checkedAt,
      });
      at += this.rng.int(5, 11) * 60 * 1000;
    }
    return rows;
  }

  private async seedTaskBlocks(): Promise<void> {
    const rows: (typeof taskBlocks.$inferInsert)[] = [];
    const sessionsByDate = new Map<string, GeneratedSession[]>();
    for (const session of this.sessions) {
      const list = sessionsByDate.get(session.localDate) ?? [];
      list.push(session);
      sessionsByDate.set(session.localDate, list);
    }
    for (const day of this.days) {
      const weekday = weekdayOf(day);
      if (weekday === 0 && !this.rng.chance(0.25)) continue;
      const tasksForDay = this.taskRows.filter((task) => task.createdDay <= day);
      if (tasksForDay.length === 0) continue;
      const hours = weekday === 0 || weekday === 6 ? [10, 14, 19] : [9, 11, 14, 16, 20];
      const count = weekday === 0 || weekday === 6 ? this.rng.int(0, 1) : this.rng.int(1, 3);
      let previousEnd: Date | null = null;
      for (let index = 0; index < count; index += 1) {
        const hour = hours[index] ?? hours[hours.length - 1] ?? 9;
        const startsAt = dateAt(day, hour, this.rng.pick([0, 15, 30]));
        if (previousEnd && startsAt.getTime() < previousEnd.getTime() + 15 * 60 * 1000) continue;
        const task = this.rng.pick(tasksForDay);
        const duration = this.rng.pick([30, 45, 60, 90]);
        const endsAt = new Date(startsAt.getTime() + duration * 60 * 1000);
        if (endsAt > this.now) continue;
        const status = this.rng.chance(0.72)
          ? 'DONE'
          : this.rng.chance(0.6)
            ? 'MISSED'
            : 'CANCELLED';
        const matchingSession = sessionsByDate
          .get(day)
          ?.find(
            (session) =>
              session.taskIds.includes(task.id) &&
              session.startedAt.getTime() >= startsAt.getTime() &&
              session.startedAt.getTime() < endsAt.getTime(),
          );
        const source = this.rng.chance(0.8) ? 'USER' : 'AUTO';
        rows.push({
          userId: this.userId,
          taskId: task.id,
          startsAt,
          endsAt,
          status,
          source,
          isLocked: source === 'USER' ? true : this.rng.chance(0.5),
          outsideAvailability: false,
          focusSessionId: matchingSession?.id ?? null,
          createdAt: new Date(Math.max(this.window.start.getTime(), startsAt.getTime() - DAY_MS)),
          updatedAt: this.now,
        });
        previousEnd = endsAt;
      }
    }
    const addedRows = rows.length;
    if (rows.length > 0) await this.tx.insert(taskBlocks).values(rows);
    this.counts.taskBlocks += addedRows;
  }

  private async seedStatsAndAchievements(): Promise<void> {
    const daily = new Map<string, typeof dailyStats.$inferInsert>();
    const hourly = new Map<string, typeof hourlyStats.$inferInsert>();
    for (const session of this.sessions) {
      const existing = daily.get(session.localDate);
      if (existing) {
        existing.focusSeconds = (existing.focusSeconds ?? 0) + session.focusSeconds;
        existing.productiveSeconds = (existing.productiveSeconds ?? 0) + session.productiveSeconds;
        existing.violationSeconds = (existing.violationSeconds ?? 0) + session.violationSeconds;
        existing.violationCount = (existing.violationCount ?? 0) + session.violationCount;
        existing.monitoredFocusSeconds =
          (existing.monitoredFocusSeconds ?? 0) + session.monitoredFocusSeconds;
        existing.monitoredProductiveSeconds =
          (existing.monitoredProductiveSeconds ?? 0) + session.monitoredProductiveSeconds;
        existing.sessionsCompleted =
          (existing.sessionsCompleted ?? 0) + (session.completed ? 1 : 0);
        existing.sessionsAborted = (existing.sessionsAborted ?? 0) + (session.completed ? 0 : 1);
        existing.updatedAt = session.endedAt;
      } else {
        daily.set(session.localDate, {
          userId: this.userId,
          localDate: session.localDate,
          focusSeconds: session.focusSeconds,
          productiveSeconds: session.productiveSeconds,
          violationSeconds: session.violationSeconds,
          violationCount: session.violationCount,
          monitoredFocusSeconds: session.monitoredFocusSeconds,
          monitoredProductiveSeconds: session.monitoredProductiveSeconds,
          sessionsCompleted: session.completed ? 1 : 0,
          sessionsAborted: session.completed ? 0 : 1,
          createdAt: session.startedAt,
          updatedAt: session.endedAt,
        });
      }
      const hour = localHourOf(session.startedAt);
      const key = `${session.localDate}:${hour}`;
      const bucket = hourly.get(key);
      if (bucket) {
        const focusSeconds = (bucket.focusSeconds ?? 0) + session.focusSeconds;
        const violationSeconds = (bucket.violationSeconds ?? 0) + session.violationSeconds;
        bucket.focusSeconds = focusSeconds;
        bucket.violationSeconds = violationSeconds;
        bucket.productiveSeconds = focusSeconds - violationSeconds;
        bucket.monitoredFocusSeconds =
          (bucket.monitoredFocusSeconds ?? 0) + session.monitoredFocusSeconds;
        bucket.monitoredProductiveSeconds =
          (bucket.monitoredProductiveSeconds ?? 0) + session.monitoredProductiveSeconds;
      } else {
        hourly.set(key, {
          userId: this.userId,
          localDate: session.localDate,
          hour,
          focusSeconds: session.focusSeconds,
          productiveSeconds: session.productiveSeconds,
          violationSeconds: session.violationSeconds,
          monitoredFocusSeconds: session.monitoredFocusSeconds,
          monitoredProductiveSeconds: session.monitoredProductiveSeconds,
          createdAt: session.startedAt,
          updatedAt: session.endedAt,
        });
      }
    }
    const dailyRows = [...daily.values()];
    const hourlyRows = [...hourly.values()];
    if (dailyRows.length > 0) await this.tx.insert(dailyStats).values(dailyRows);
    if (hourlyRows.length > 0) await this.tx.insert(hourlyStats).values(hourlyRows);
    this.counts.dailyStats += dailyRows.length;
    this.counts.hourlyStats += hourlyRows.length;

    const achievements: (typeof goalAchievements.$inferInsert)[] = [];
    const seen = new Set<string>();
    const addAchievement = (
      period: 'DAILY' | 'WEEKLY' | 'MONTHLY',
      day: string,
      targetMinutes: number,
    ) => {
      const bounds = getPeriodBounds(period, day, 'SUNDAY');
      const key = `${period}:${bounds.startDate}`;
      if (seen.has(key)) return;
      seen.add(key);
      const achievedAt = dateAt(bounds.endDate, 20);
      if (achievedAt > this.now) return;
      achievements.push({
        userId: this.userId,
        period,
        periodStart: bounds.startDate,
        targetMinutes,
        achievedAt,
        createdAt: achievedAt,
      });
    };
    for (const row of dailyRows) {
      const productiveSeconds = row.productiveSeconds ?? 0;
      if (productiveSeconds >= 120 * 60) addAchievement('DAILY', row.localDate, 120);
    }
    const weeklyTotals = new Map<string, number>();
    const monthlyTotals = new Map<string, number>();
    for (const row of dailyRows) {
      const productiveSeconds = row.productiveSeconds ?? 0;
      const week = getPeriodBounds('WEEKLY', row.localDate, 'SUNDAY');
      const month = getPeriodBounds('MONTHLY', row.localDate, 'SUNDAY');
      weeklyTotals.set(week.startDate, (weeklyTotals.get(week.startDate) ?? 0) + productiveSeconds);
      monthlyTotals.set(
        month.startDate,
        (monthlyTotals.get(month.startDate) ?? 0) + productiveSeconds,
      );
    }
    for (const [weekStart, seconds] of weeklyTotals) {
      if (seconds >= 600 * 60) addAchievement('WEEKLY', weekStart, 600);
    }
    for (const [monthStart, seconds] of monthlyTotals) {
      if (seconds >= 2400 * 60) addAchievement('MONTHLY', monthStart, 2400);
    }
    if (achievements.length > 0) await this.tx.insert(goalAchievements).values(achievements);
    this.counts.goalAchievements += achievements.length;
  }

  private async seedNotifications(androidDeviceId: string): Promise<void> {
    const types: NotificationType[] = [
      'GOAL_ACHIEVED',
      'SESSION_ABANDONED',
      'TASK_BLOCK_STARTING',
      'SCHEDULE_UPDATED',
      'STREAK_AT_RISK',
      'STREAK_FREEZE_USED',
      'DEVICE_PAIRED',
      'DATA_EXPORT_READY',
      'DEADLINE_APPROACHING',
      'AI_QUOTA_EXCEEDED',
    ];
    const rows: (typeof notifications.$inferInsert)[] = [];
    const usedDedupeKeys = new Set<string>();
    for (let index = 0; index < 28; index += 1) {
      const type = this.rng.pick(types);
      const definition = NOTIFICATION_TYPE_DEFINITIONS[type];
      const createdAt = new Date(
        this.window.start.getTime() +
          this.rng.int(0, Math.max(1, this.now.getTime() - this.window.start.getTime())),
      );
      const read = this.rng.chance(index < 18 ? 0.9 : 0.35);
      const params: Record<string, string | number> = {
        localDate: localDateOf(createdAt),
      };
      if (type === 'GOAL_ACHIEVED') {
        params.period = 'DAILY';
        params.periodStart = localDateOf(createdAt);
      } else if (type === 'SESSION_ABANDONED') {
        const session = this.sessions.length > 0 ? this.rng.pick(this.sessions) : null;
        params.sessionId = session?.id ?? randomUUID();
      } else if (type === 'DEVICE_PAIRED') {
        params.deviceId = androidDeviceId;
      } else if (type === 'TASK_BLOCK_STARTING') {
        params.taskBlockId = randomUUID();
        params.title = this.rng.pick(this.taskRows).title;
      } else if (type === 'STREAK_AT_RISK' || type === 'STREAK_FREEZE_USED') {
        params.count = this.rng.int(3, 21);
      } else if (type === 'DATA_EXPORT_READY') {
        params.exportId = randomUUID();
      } else if (type === 'DEADLINE_APPROACHING') {
        params.largeTaskId = randomUUID();
        params.daysBefore = this.rng.int(1, 7);
      } else if (type === 'AI_QUOTA_EXCEEDED') {
        params.feature = 'SCREEN_CHECK';
      }
      let dedupeKey: string | null = null;
      if (definition.dedupeKey && this.rng.chance(0.4)) {
        const candidate = fillTemplate(definition.dedupeKey, params);
        if (!usedDedupeKeys.has(candidate)) {
          usedDedupeKeys.add(candidate);
          dedupeKey = candidate;
        }
      }
      rows.push({
        userId: this.userId,
        type,
        titleKey: definition.titleKey,
        bodyKey: definition.bodyKey,
        params,
        readAt: read
          ? new Date(Math.min(this.now.getTime(), createdAt.getTime() + 3600 * 1000))
          : null,
        deliveredChannels: definition.defaultChannels.filter(
          (channel) => channel !== 'EMAIL' && channel !== 'LOCAL',
        ),
        dedupeKey,
        createdAt,
        updatedAt: createdAt,
      });
    }
    await this.tx.insert(notifications).values(rows);
    this.counts.notifications += rows.length;
  }

  private async seedStorageAndAudit(): Promise<void> {
    const storedObjectId = randomUUID();
    const exportCreatedAt = dateAt(addDays(this.window.endDate, -2), 19);
    await this.tx.insert(storedObjects).values({
      id: storedObjectId,
      userId: this.userId,
      purpose: 'DATA_EXPORT',
      sizeBytes: 52480,
      mimeType: 'application/zip',
      sha256: randomHex(32),
      keyVersion: 1,
      deletedAt: null,
      createdAt: exportCreatedAt,
      updatedAt: exportCreatedAt,
    });
    await this.tx.insert(dataExports).values({
      userId: this.userId,
      status: 'READY',
      storedObjectId,
      expiresAt: new Date(this.now.getTime() + 7 * DAY_MS),
      createdAt: exportCreatedAt,
      updatedAt: exportCreatedAt,
    });
    const actions = [
      ['AUTH_REGISTERED', this.window.start],
      ['AUTH_EMAIL_VERIFIED', new Date(this.window.start.getTime() + 10 * 60 * 1000)],
      ['AUTH_LOGIN', dateAt(addDays(this.window.startDate, 3), 8)],
      ['AUTH_LOGIN', dateAt(addDays(this.window.startDate, 7), 9)],
      ['AUTH_LOGIN', dateAt(addDays(this.window.startDate, 14), 8)],
      ['AUTH_PASSWORD_RESET', dateAt(addDays(this.window.startDate, 18), 20)],
      ['AUTH_LOGIN', dateAt(addDays(this.window.startDate, 23), 7)],
      ['AUTH_LOGOUT_ALL', dateAt(addDays(this.window.startDate, 11), 9)],
    ] as const;
    await this.tx.insert(auditLogs).values(
      actions.map(([action, createdAt]) => ({
        userId: this.userId,
        actorRole: 'USER',
        action,
        entity: 'USER',
        entityId: this.userId,
        details: null,
        ipHash: randomHex(32),
        createdAt,
      })),
    );
    this.counts.storedObjects += 1;
    this.counts.dataExports += 1;
    this.counts.auditLogs += actions.length;
  }

  private async seedPairing(androidDeviceId: string): Promise<void> {
    const session = this.sessions[Math.floor(this.sessions.length / 2)];
    const createdAt = dateAt(addDays(this.window.startDate, 5), 9);
    await this.tx.insert(pairingCodes).values({
      userId: this.userId,
      purpose: 'ANDROID_PAIRING',
      codeHash: randomHex(32),
      focusSessionId: null,
      expiresAt: new Date(createdAt.getTime() + 2 * 60 * 1000),
      consumedAt: new Date(createdAt.getTime() + 60 * 1000),
      consumedByDeviceId: androidDeviceId,
      createdAt,
      updatedAt: new Date(createdAt.getTime() + 60 * 1000),
    });
    if (session) {
      await this.tx.insert(companionOffers).values({
        userId: this.userId,
        focusSessionId: session.id,
        expiresAt: new Date(session.startedAt.getTime() + 10 * 60 * 1000),
        acceptedByDeviceId: androidDeviceId,
        acceptedAt: new Date(session.startedAt.getTime() + 2 * 60 * 1000),
        closedReason: 'ACCEPTED',
        createdAt: session.startedAt,
        updatedAt: new Date(session.startedAt.getTime() + 2 * 60 * 1000),
      });
    }
    this.counts.pairingCodes += 1;
    if (session) this.counts.companionOffers += 1;
  }

  private async seedAiUsage(): Promise<void> {
    const rows: (typeof aiUsage.$inferInsert)[] = [];
    const byDate = new Map<string, number>();
    for (const session of this.sessions) {
      if (session.monitoredFocusSeconds <= 0) continue;
      byDate.set(session.localDate, (byDate.get(session.localDate) ?? 0) + this.rng.int(2, 12));
    }
    for (const [localDate, count] of byDate) {
      const scheduled = dateAt(localDate, 21);
      const createdAt = scheduled > this.now ? this.now : scheduled;
      rows.push({
        userId: this.userId,
        localDate,
        feature: 'SCREEN_CHECK',
        count,
        inputTokens: count * this.rng.int(600, 1200),
        outputTokens: count * this.rng.int(15, 45),
        createdAt,
        updatedAt: createdAt,
      });
    }
    if (rows.length > 0) await this.tx.insert(aiUsage).values(rows);
    this.counts.aiUsage += rows.length;
  }
}

type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  chance: (probability: number) => boolean;
};

function createRng(seed: string): Rng {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const next = (): number => {
    hash += 0x6d2b79f5;
    let value = hash;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => {
      if (items.length === 0) throw new Error('Cannot pick from an empty list');
      const index = Math.min(items.length - 1, Math.floor(next() * items.length));
      return items[index] as (typeof items)[number];
    },
    chance: (probability) => next() < probability,
  };
}

function eachDate(startDate: string, endDate: string): string[] {
  const days: string[] = [];
  for (let day = startDate; day <= endDate; day = addDays(day, 1)) days.push(day);
  return days;
}

function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) throw new Error(`Invalid local date: ${day}`);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

function weekdayOf(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) throw new Error(`Invalid local date: ${day}`);
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay();
}

function weekdayIndex(weekday: Weekday): number {
  return ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].indexOf(
    weekday,
  );
}

function startOfWeekSunday(day: string): string {
  return addDays(day, -weekdayOf(day));
}

function localDateOf(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: DEMO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

function localHourOf(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DEMO_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(instant);
  return Number(parts.find((part) => part.type === 'hour')?.value ?? '0') % 24;
}

function dateAt(day: string, hour: number, minute = 0): Date {
  const normalizedHour = Math.min(23, Math.max(0, hour));
  return new Date(
    Date.parse(`${day}T00:00:00Z`) +
      normalizedHour * 60 * 60 * 1000 +
      minute * 60 * 1000 -
      DEMO_OFFSET_MS,
  );
}

function randomHex(bytes: number): string {
  return Array.from({ length: bytes }, () =>
    Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0'),
  ).join('');
}

function fillTemplate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match,
  );
}

function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = rng.int(0, index);
    const value = copy[index];
    const other = copy[swap];
    if (value === undefined || other === undefined) continue;
    copy[index] = other;
    copy[swap] = value;
  }
  return copy;
}

function sampleComponents(rng: Rng): MonitoringComponent[] {
  const pool: MonitoringComponent[] = ['FACE', 'GAZE', 'HAND', 'SCREEN', 'MOBILE_PRESENCE'];
  const count = rng.int(1, 3);
  const selected = new Set<MonitoringComponent>();
  while (selected.size < count) selected.add(rng.pick(pool));
  if (!selected.has('SCREEN') && rng.chance(0.2)) selected.add('SCREEN');
  return [...selected];
}

function pickTasks(rng: Rng, taskRows: GeneratedTask[], count: number): GeneratedTask[] {
  if (taskRows.length === 0) return [];
  const selected = new Map<string, GeneratedTask>();
  let attempts = 0;
  while (selected.size < Math.min(count, taskRows.length) && attempts < 40) {
    const task = rng.pick(taskRows);
    selected.set(task.id, task);
    attempts += 1;
  }
  return [...selected.values()].slice(0, count);
}

function splitTaskTime(
  tasks: GeneratedTask[],
  focusSeconds: number,
  productiveSeconds: number,
): { taskId: string; title: string; focusSeconds: number; productiveSeconds: number }[] {
  if (tasks.length === 0) return [];
  const focusParts = splitSeconds(focusSeconds, tasks.length);
  const productiveParts = splitProductive(focusParts, productiveSeconds);
  return tasks.map((task, index) => ({
    taskId: task.id,
    title: task.title,
    focusSeconds: focusParts[index] ?? 0,
    productiveSeconds: productiveParts[index] ?? 0,
  }));
}

function splitSeconds(total: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(total / count);
  const parts = Array<number>(count).fill(base);
  let remainder = total - base * count;
  for (let index = 0; remainder > 0; index = (index + 1) % count) {
    parts[index] = (parts[index] ?? 0) + 1;
    remainder -= 1;
  }
  return parts;
}

function splitProductive(focusParts: number[], productiveSeconds: number): number[] {
  const totalFocus = focusParts.reduce((total, value) => total + value, 0);
  if (totalFocus === 0) return focusParts.map(() => 0);
  const parts = focusParts.map((focus) => Math.floor((productiveSeconds * focus) / totalFocus));
  let remainder = productiveSeconds - parts.reduce((total, value) => total + value, 0);
  for (let index = 0; remainder > 0 && index < parts.length; index = (index + 1) % parts.length) {
    const focus = focusParts[index] ?? 0;
    if ((parts[index] ?? 0) < focus) {
      parts[index] = (parts[index] ?? 0) + 1;
      remainder -= 1;
    }
  }
  return parts;
}
