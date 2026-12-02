import { Injectable } from '@nestjs/common';
import type {
  CreateWebAllowlistEntryInput,
  UpdateEnforcementSettingsInput,
} from '@fokuslah/schemas';
import {
  DEFAULT_WEB_ENFORCEMENT_SETTINGS,
  WEB_ALLOWLIST_MAX,
  normalizeRegistrableDomain,
} from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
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
  ) {}

  async getSettings(userId: string) {
    return (await this.repo.settings(userId)) ?? { ...DEFAULT_WEB_ENFORCEMENT_SETTINGS };
  }

  updateSettings(userId: string, input: UpdateEnforcementSettingsInput) {
    return this.repo.withOwner(userId, (tx) =>
      this.repo.patch(tx, userId, input, this.clock.now()),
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
