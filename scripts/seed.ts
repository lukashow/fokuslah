// Compatibility entry point for direct scripts/seed.ts invocations. The same API-owned
// CLI as pnpm db:seed supplies the approved bcrypt adapter to the DB seed transaction.
import '../apps/api/scripts/seed';
