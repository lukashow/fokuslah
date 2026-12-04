import { Inject, Injectable } from '@nestjs/common';
import {
  CreatePresetSchema,
  type CreateMediaAssetInput,
  type CreatePresetInput,
  type UpdateMediaAssetInput,
  type UpdatePresetInput,
} from '@fokuslah/schemas';
import {
  isAndroidPresetKind,
  normalizeRegistrableDomain,
  normalizeYoutubeVideoId,
  type PresetKind,
} from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AdminPresetsRepository } from './admin-presets.repository';
import { AdminMediaRepository } from './admin-media.repository';
import { MediaManifest } from './media-manifest';

@Injectable()
export class AdminService {
  constructor(
    @Inject(AdminPresetsRepository) private readonly presets: AdminPresetsRepository,
    @Inject(AdminMediaRepository) private readonly media: AdminMediaRepository,
    @Inject(MediaManifest) private readonly manifest: MediaManifest,
    @Inject(Clock) private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: Pick<ApiEnv, 'FEATURE_ENFORCEMENT'>,
  ) {}

  private checkKind(kind: PresetKind) {
    if (!this.env.FEATURE_ENFORCEMENT && isAndroidPresetKind(kind))
      throw new AppException('FEATURE_DISABLED');
  }

  listPresets(kind?: PresetKind) {
    if (kind) this.checkKind(kind);
    return this.presets.list(kind, this.env.FEATURE_ENFORCEMENT);
  }
  private prepare(input: CreatePresetInput) {
    this.checkKind(input.kind);
    // PATCH does not contain kind. Validate the merged record while its row is locked.
    const parsed = CreatePresetSchema.safeParse(input);
    if (!parsed.success) throw new AppException('VALIDATION_FAILED');
    const values = parsed.data;
    if (values.kind === 'DISTRACTION_SITES' || values.kind === 'ALLOWLIST_SITES') {
      values.items = [
        ...new Set(
          values.items.map((item) => {
            const domain = normalizeRegistrableDomain(item);
            if (!domain) throw new AppException('VALIDATION_FAILED');
            return domain;
          }),
        ),
      ];
    }
    return values;
  }

  createPreset(actor: string, input: CreatePresetInput) {
    return this.presets.create(actor, this.prepare(input));
  }
  updatePreset(actor: string, id: string, changes: UpdatePresetInput) {
    return this.presets.update(
      actor,
      id,
      this.clock.now(),
      ({ kind, key, nameKey, category, items, isActive, sortOrder }) =>
        this.prepare({ kind, key, nameKey, category, items, isActive, sortOrder, ...changes }),
    );
  }
  removePreset(actor: string, id: string) {
    return this.presets.remove(actor, id, (kind) => this.checkKind(kind));
  }

  listMedia() {
    return this.media.list();
  }
  createMedia(actor: string, input: CreateMediaAssetInput) {
    const url =
      input.source === 'STREAM'
        ? input.kind === 'MUSIC' && input.url
        : input.source === 'STATIC'
          ? this.manifest.has(input.url) && input.url
          : input.kind === 'BACKGROUND_VIDEO' && normalizeYoutubeVideoId(input.url);
    if (!url) throw new AppException('VALIDATION_FAILED');
    return this.media.create(actor, { ...input, sortOrder: input.sortOrder ?? 0, url });
  }
  updateMedia(actor: string, id: string, input: UpdateMediaAssetInput) {
    return this.media.update(actor, id, input, this.clock.now());
  }
}
