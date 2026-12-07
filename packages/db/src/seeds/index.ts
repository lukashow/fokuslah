import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../client';
import { mediaAssets } from '../schema/tools';
import { presets } from '../schema/presets';
import { seedAdmin, type SeedAdmin, type SeedHash } from './admin';
import { mediaAssetSeeds } from './media-assets';
import { legacySitePresetItems, presetSeeds } from './presets';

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
    for (const [key, previous] of Object.entries(legacySitePresetItems)) {
      const next = presetSeeds.find((preset) => preset.key === key);
      if (!next) continue;
      await tx
        .update(presets)
        .set({ items: next.items })
        .where(
          and(
            eq(presets.kind, 'DISTRACTION_SITES'),
            eq(presets.key, key),
            sql`${presets.items} = ARRAY[${sql.join(
              previous.map((domain) => sql`${domain}`),
              sql`, `,
            )}]::text[]`,
          ),
        );
    }
    await tx
      .insert(mediaAssets)
      .values(mediaAssetSeeds)
      .onConflictDoNothing({ target: mediaAssets.id });
  });
}
