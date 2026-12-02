import { Inject, Injectable } from '@nestjs/common';
import { CALIBRATION_PROFILE_MAX } from '@fokuslah/shared';
import type {
  CreateCalibrationProfileDto,
  UpdateCalibrationProfileDto,
} from './dto/calibration-profile.dto';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import {
  CalibrationProfilesRepository,
  type ProfileRow,
} from './calibration-profiles.repository';

function toResponse(row: ProfileRow) {
  return {
    id: row.id,
    name: row.name,
    cameraSource: row.cameraSource,
    deviceLabel: row.deviceLabel,
    algorithmVersion: row.algorithmVersion,
    components: row.components,
    headBounds: row.headBounds,
    gazeBounds: row.gazeBounds,
    handSamples: row.handSamples,
    isDefault: row.isDefault,
    lastValidatedAt: row.lastValidatedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class CalibrationProfilesService {
  constructor(
    @Inject(CalibrationProfilesRepository) private readonly repo: CalibrationProfilesRepository,
    @Inject(Clock) private readonly clock: Clock,
  ) {}

  async list(userId: string) {
    return (await this.repo.list(userId)).map(toResponse);
  }

  create(userId: string, input: CreateCalibrationProfileDto) {
    return this.repo.withOwnerLock(userId, async (tx) => {
      const existing = await this.repo.countByUser(userId, tx);
      if (existing >= CALIBRATION_PROFILE_MAX) throw new AppException('CALIBRATION_PROFILE_LIMIT');
      if (await this.repo.nameExists(userId, input.name, undefined, tx))
        throw new AppException('CALIBRATION_PROFILE_NAME_TAKEN');

      const now = this.clock.now();

      if (input.isDefault) {
        await this.repo.clearDefault(userId, input.cameraSource, tx);
      }

      const row = await this.repo.insert(
        userId,
        {
          name: input.name,
          cameraSource: input.cameraSource,
          deviceLabel: input.deviceLabel ?? null,
          algorithmVersion: input.algorithmVersion,
          components: input.components,
          headBounds: input.headBounds ?? null,
          gazeBounds: input.gazeBounds ?? null,
          handSamples: input.handSamples ?? null,
          isDefault: input.isDefault ?? false,
          createdAt: now,
          updatedAt: now,
        },
        tx,
      );
      return toResponse(row);
    });
  }

  async update(userId: string, id: string, input: UpdateCalibrationProfileDto) {
    const existing = await this.repo.findOwned(userId, id);
    if (!existing) throw new AppException('CALIBRATION_PROFILE_NOT_FOUND');

    if (input.name !== undefined && input.name !== existing.name) {
      if (await this.repo.nameExists(userId, input.name, id))
        throw new AppException('CALIBRATION_PROFILE_NAME_TAKEN');
    }

    if (input.components !== undefined) {
      const components = input.components;
      if (existing.cameraSource === 'WEBCAM' && components.includes('HAND'))
        throw new AppException('CALIBRATION_PROFILE_SOURCE_MISMATCH');
      if (
        existing.cameraSource === 'PHONE_CAMERA' &&
        (components.length !== 1 || components[0] !== 'HAND')
      )
        throw new AppException('CALIBRATION_PROFILE_SOURCE_MISMATCH');
    }

    if (input.isDefault) {
      await this.repo.withOwnerLock(userId, async (tx) => {
        await this.repo.clearDefault(userId, existing.cameraSource, tx);
      });
    }

    const now = this.clock.now();
    const row = await this.repo.update(
      userId,
      id,
      {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.deviceLabel !== undefined && { deviceLabel: input.deviceLabel ?? null }),
        ...(input.components !== undefined && { components: input.components }),
        ...(input.headBounds !== undefined && { headBounds: input.headBounds ?? null }),
        ...(input.gazeBounds !== undefined && { gazeBounds: input.gazeBounds ?? null }),
        ...(input.handSamples !== undefined && { handSamples: input.handSamples ?? null }),
        ...(input.isDefault !== undefined && { isDefault: input.isDefault }),
        ...(input.lastValidatedAt !== undefined && {
          lastValidatedAt: input.lastValidatedAt ? new Date(input.lastValidatedAt) : null,
        }),
      },
      now,
    );
    if (!row) throw new AppException('CALIBRATION_PROFILE_NOT_FOUND');
    return toResponse(row);
  }

  async remove(userId: string, id: string) {
    if (!(await this.repo.remove(userId, id)))
      throw new AppException('CALIBRATION_PROFILE_NOT_FOUND');
  }
}
