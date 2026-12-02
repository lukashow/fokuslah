import type { Database } from '../client';
import { mediaAssets } from '../schema/tools';
import { presets } from '../schema/presets';
import { seedAdmin, type SeedAdmin, type SeedHash } from './admin';
import { mediaAssetSeeds } from './media-assets';
import { presetSeeds } from './presets';

export { WATER_HABIT_ICON, WATER_HABIT_NAME, waterHabitValues } from './water-habit';

/** Seed catalog additions without overwriting administrator edits on repeat runs. */
export async function seedDatabase(
  db: Database,
  admin: SeedAdmin,
  hasher: SeedHash,
): Promise<void> {
  await db.transaction(async (tx) => {
    await seedAdmin(tx, admin, hasher);
    await tx.insert(presets).values(presetSeeds).onConflictDoNothing({ target: presets.key });
    await tx
      .insert(mediaAssets)
      .values(mediaAssetSeeds)
      .onConflictDoNothing({ target: mediaAssets.id });
  });
}
