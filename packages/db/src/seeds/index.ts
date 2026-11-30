import { db } from '../client';
import { users, teams, projects } from '../schema';

export async function seed() {
  console.log('Seeding initial database data...');
  // Seed initial demo data here
  console.log('Database seeded successfully.');
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
