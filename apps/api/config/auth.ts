import { envConfig } from './env';

export const authConfig = {
  jwtSecret: envConfig.jwtSecret,
  expiresIn: envConfig.jwtExpiration,
  refreshTokenSecret: envConfig.refreshTokenSecret,
  refreshTokenExpiresIn: envConfig.refreshTokenExpiration,
};
