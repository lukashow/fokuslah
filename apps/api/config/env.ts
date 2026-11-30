import 'dotenv/config';

export const envConfig = {
  port: parseInt(process.env.PORT || '4000', 10),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://fokuslah_user:fokuslah_secret@localhost:5432/fokuslah_db',
  jwtSecret: process.env.JWT_SECRET || 'fokuslah-dev-secret-key-replace',
  jwtExpiration: process.env.JWT_EXPIRATION || '15m',
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET || 'fokuslah-refresh-secret',
  refreshTokenExpiration: process.env.REFRESH_TOKEN_EXPIRATION || '7d',
};
