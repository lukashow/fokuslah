const configuredOrigin = process.env.FOKUSLAH_LOCAL_WEB_URL ?? 'http://localhost:3000';

if (configuredOrigin !== 'http://localhost:3000' && configuredOrigin !== 'http://127.0.0.1:3000') {
  throw new Error('Local auth smoke requires the loopback Web origin printed by dev:auth');
}

export const web = configuredOrigin;
