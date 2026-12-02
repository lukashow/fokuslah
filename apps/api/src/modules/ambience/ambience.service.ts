import { Injectable } from '@nestjs/common';
import type { MediaAssetQuery } from '@fokuslah/schemas';
import { AmbienceRepository } from './ambience.repository';

@Injectable()
export class AmbienceService {
  constructor(private readonly repository: AmbienceRepository) {}

  /** FR-TLS-16: the public catalog exposes active assets only. */
  listMedia(query: MediaAssetQuery) {
    return this.repository.listActive(query.kind);
  }
}
