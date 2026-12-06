import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw?: string): string[] => {
  if (!raw) return ['http://localhost:3000'];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  corsAllowedOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
};
