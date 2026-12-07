import { Inject, Injectable } from '@nestjs/common';
import {
  DISTRACTION_APP_NAME_MAX,
  DISTRACTION_TARGET_MAX,
  normalizeRegistrableDomain,
  isAndroidPresetKind,
  type DistractionTargetType,
} from '@fokuslah/shared';
import type {
  CreateDistractionTargetDto,
  CreateDistractionTargetsDto,
  UpdateDistractionTargetDto,
} from './dto/distraction-targets.dto';
import { Clock } from '../../common/clock/clock';
import { EnforcementStateService } from '../enforcement/enforcement-state.service';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import {
  DistractionTargetsRepository,
  type PresetRow,
  type TargetRow,
} from './distraction-targets.repository';

function normalized(type: DistractionTargetType, raw: string) {
  const value = type === 'DOMAIN' ? normalizeRegistrableDomain(raw) : raw.trim();
  if (!value || (type === 'APP_NAME' && value.length > DISTRACTION_APP_NAME_MAX))
    throw new AppException('VALIDATION_FAILED');
  return value;
}
function target(row: TargetRow) {
  const {
    id,
    type,
    value,
    category,
    presetId,
    blockInFocusMode,
    blockUntilDailyGoal,
    createdAt,
    updatedAt,
  } = row;
  return {
    id,
    type,
    value,
    category,
    presetId,
    blockInFocusMode,
    blockUntilDailyGoal,
    createdAt,
    updatedAt,
  };
}

@Injectable()
export class DistractionTargetsService {
  constructor(
    @Inject(DistractionTargetsRepository) private readonly repo: DistractionTargetsRepository,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'FEATURE_ENFORCEMENT'>,
    @Inject(EnforcementStateService)
    private readonly enforcement: Pick<EnforcementStateService, 'changed'>,
  ) {}
  async list(userId: string) {
    return (await this.repo.list(userId)).map(target);
  }
  async create(userId: string, input: CreateDistractionTargetDto) {
    const value = normalized(input.type, input.value);
    const result = await this.repo.withOwnerLock(userId, async (tx) => {
      const rows = await this.repo.list(userId, tx);
      if (rows.some((row) => row.type === input.type && row.value === value))
        throw new AppException('DISTRACTION_TARGET_EXISTS');
      if (rows.length >= DISTRACTION_TARGET_MAX) throw new AppException('DISTRACTION_TARGET_LIMIT');
      const now = this.clock.now();
      const [created] = await this.repo.insert(
        userId,
        [
          {
            type: input.type,
            value,
            category: input.category,
            blockInFocusMode: input.blockInFocusMode,
            blockUntilDailyGoal: input.blockUntilDailyGoal,
            createdAt: now,
            updatedAt: now,
          },
        ],
        tx,
      );
      if (!created) throw new AppException('INTERNAL_ERROR');
      return target(created);
    });
    if (result.type === 'DOMAIN') await this.enforcement.changed(userId);
    return result;
  }
  /** One transaction for onboarding "select all"; existing targets are skipped. */
  async createMany(userId: string, input: CreateDistractionTargetsDto) {
    const unique = new Map<string, CreateDistractionTargetDto>();
    for (const item of input.targets) {
      const value = normalized(item.type, item.value);
      const key = `${item.type}:${value}`;
      if (!unique.has(key)) unique.set(key, { ...item, value });
    }
    const result = await this.repo.withOwnerLock(userId, async (tx) => {
      const rows = await this.repo.list(userId, tx);
      const existing = new Set(rows.map((row) => `${row.type}:${row.value}`));
      const additions = [...unique.entries()].filter(([key]) => !existing.has(key));
      if (rows.length + additions.length > DISTRACTION_TARGET_MAX)
        throw new AppException('DISTRACTION_TARGET_LIMIT');
      if (!additions.length) return [];
      const now = this.clock.now();
      return (
        await this.repo.insert(
          userId,
          additions.map(([, item]) => ({
            type: item.type,
            value: item.value,
            category: item.category,
            blockInFocusMode: item.blockInFocusMode,
            blockUntilDailyGoal: item.blockUntilDailyGoal,
            createdAt: now,
            updatedAt: now,
          })),
          tx,
        )
      ).map(target);
    });
    if (result.some((t) => t.type === 'DOMAIN')) await this.enforcement.changed(userId);
    return result;
  }
  async fromPreset(userId: string, presetId: string) {
    const result = await this.repo.withOwnerLock(userId, async (tx) => {
      const p = await this.repo.activePreset(presetId, tx);
      if (!p || (p.kind !== 'DISTRACTION_SITES' && p.kind !== 'DISTRACTING_APPS'))
        throw new AppException('PRESET_NOT_FOUND');
      const rows = await this.repo.list(userId, tx);
      const type = p.kind === 'DISTRACTION_SITES' ? 'DOMAIN' : 'APP_NAME';
      const existing = new Set(rows.filter((row) => row.type === type).map((row) => row.value));
      const values = [...new Set(p.items.map((item) => normalized(type, item)))].filter(
        (value) => !existing.has(value),
      );
      if (rows.length + values.length > DISTRACTION_TARGET_MAX)
        throw new AppException('DISTRACTION_TARGET_LIMIT');
      if (!values.length) return [];
      const now = this.clock.now();
      return (
        await this.repo.insert(
          userId,
          values.map((value) => ({
            type,
            value,
            category: p.category ?? 'OTHER',
            presetId: p.id,
            createdAt: now,
            updatedAt: now,
          })),
          tx,
        )
      ).map(target);
    });
    if (result.some((t) => t.type === 'DOMAIN')) await this.enforcement.changed(userId);
    return result;
  }
  async update(userId: string, id: string, input: UpdateDistractionTargetDto) {
    const row = await this.repo.update(
      userId,
      id,
      {
        category: input.category,
        blockInFocusMode: input.blockInFocusMode,
        blockUntilDailyGoal: input.blockUntilDailyGoal,
      },
      this.clock.now(),
    );
    if (!row) throw new AppException('DISTRACTION_TARGET_NOT_FOUND');
    if (row.type === 'DOMAIN') await this.enforcement.changed(userId);
    return target(row);
  }
  async remove(userId: string, id: string) {
    if (!(await this.repo.remove(userId, id)))
      throw new AppException('DISTRACTION_TARGET_NOT_FOUND');
    await this.enforcement.changed(userId);
  }
  async listActivePresets(kind?: PresetRow['kind']) {
    if (!this.env.FEATURE_ENFORCEMENT && kind && isAndroidPresetKind(kind))
      throw new AppException('FEATURE_DISABLED');
    return this.repo.listActivePresets(kind, this.env.FEATURE_ENFORCEMENT);
  }
}
