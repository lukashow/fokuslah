import { Inject, Injectable, Optional } from '@nestjs/common';
import type {
  CreateWebAllowlistEntryInput,
  ReplaceAndroidAppRulesInput,
  UpdateEnforcementSettingsInput,
} from '@fokuslah/schemas';
import {
  ANDROID_APP_RULE_MAX,
  DEFAULT_ANDROID_ENFORCEMENT_SETTINGS,
  DEFAULT_WEB_ENFORCEMENT_SETTINGS,
  WEB_ALLOWLIST_MAX,
  normalizeRegistrableDomain,
} from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { EnforcementWritesRepository } from './enforcement-writes.repository';

function domain(value: string) {
  const normalized = normalizeRegistrableDomain(value);
  if (!normalized) throw new AppException('VALIDATION_FAILED');
  return normalized;
}

@Injectable()
export class EnforcementPolicyService {
  constructor(
    private readonly repo: EnforcementWritesRepository,
    private readonly clock: Clock,
    @Optional() @Inject(API_ENV) private readonly env?: Pick<ApiEnv, 'FEATURE_ENFORCEMENT'>,
  ) {}

  private get androidEnabled(): boolean {
    return Boolean(this.env?.FEATURE_ENFORCEMENT);
  }

  async getSettings(userId: string) {
    return (await this.settingsSnapshot(userId)).settings;
  }

  async settingsSnapshot(userId: string) {
    const includeAndroid = this.androidEnabled;
    const row = await this.repo.settings(userId, includeAndroid);
    const defaults = includeAndroid
      ? { ...DEFAULT_WEB_ENFORCEMENT_SETTINGS, ...DEFAULT_ANDROID_ENFORCEMENT_SETTINGS }
      : { ...DEFAULT_WEB_ENFORCEMENT_SETTINGS };
    return { settings: row ?? defaults, saved: row !== undefined };
  }

  updateSettings(userId: string, input: UpdateEnforcementSettingsInput) {
    const includeAndroid = this.androidEnabled;
    if (
      !includeAndroid &&
      (input.androidFocusEnabled !== undefined ||
        input.androidDailyEnabled !== undefined ||
        input.suppressNotifications !== undefined ||
        input.notificationSuppressionMode !== undefined)
    ) {
      throw new AppException('FEATURE_DISABLED');
    }
    return this.repo.withOwner(userId, (tx) =>
      this.repo.patch(tx, userId, input, this.clock.now(), includeAndroid),
    );
  }

  listAndroidRules(userId: string) {
    if (!this.androidEnabled) throw new AppException('FEATURE_DISABLED');
    return this.repo.listAndroidRules(userId);
  }

  replaceAndroidRules(userId: string, input: ReplaceAndroidAppRulesInput) {
    if (!this.androidEnabled) throw new AppException('FEATURE_DISABLED');
    if (input.rules.length > ANDROID_APP_RULE_MAX) {
      throw new AppException('ANDROID_RULE_LIMIT');
    }
    return this.repo.withOwner(userId, (tx) =>
      this.repo.replaceAndroidRules(tx, userId, input.rules, this.clock.now()),
    );
  }

  listAllowlist(userId: string) {
    return this.repo.list(userId);
  }

  createAllowlist(userId: string, input: CreateWebAllowlistEntryInput) {
    const normalized = domain(input.domain);
    return this.repo.withOwner(userId, async (tx) => {
      const entries = await this.repo.list(userId, tx);
      if (entries.some((row) => row.domain === normalized))
        throw new AppException('ALLOWLIST_ENTRY_EXISTS');
      if (entries.length >= WEB_ALLOWLIST_MAX) throw new AppException('ALLOWLIST_LIMIT');
      const [created] = await this.repo.insertEntries(
        tx,
        userId,
        [normalized],
        null,
        this.clock.now(),
      );
      if (!created) throw new AppException('INTERNAL_ERROR');
      return created;
    });
  }

  copyAllowlist(userId: string, presetId: string) {
    return this.repo.withOwner(userId, async (tx) => {
      const preset = await this.repo.preset(tx, presetId);
      if (!preset) throw new AppException('PRESET_NOT_FOUND');
      const rows = await this.repo.list(userId, tx);
      const existing = new Set(rows.map((row) => row.domain));
      const added = [...new Set(preset.items.map(domain))].filter((value) => !existing.has(value));
      if (rows.length + added.length > WEB_ALLOWLIST_MAX) throw new AppException('ALLOWLIST_LIMIT');
      return added.length
        ? this.repo.insertEntries(tx, userId, added, preset.id, this.clock.now())
        : [];
    });
  }

  deleteAllowlist(userId: string, id: string) {
    return this.repo.withOwner(userId, (tx) => this.repo.remove(tx, userId, id));
  }
}
