'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const drizzle_kit_1 = require('drizzle-kit');
exports.default = (0, drizzle_kit_1.defineConfig)({
  schema: './src/schema/index.ts',
  out: './src/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgresql://fokuslah_user:fokuslah_secret@localhost:5432/fokuslah_db',
  },
});
//# sourceMappingURL=drizzle.config.js.map
