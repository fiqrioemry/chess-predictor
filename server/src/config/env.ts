const databaseConfig = {
  PORT: process.env.PORT || "5002",
  MODE: process.env.NODE_ENV || "development",
  HOST: process.env.HOSTNAME || "localhost",
  SERVER_URL: process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5002}`,
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:5173",
  CACHING_MAX_AGE: process.env.CACHING_MAX_AGE ? parseInt(process.env.CACHING_MAX_AGE) : 86400,
  SESSION_SECRET: process.env.SESSION_SECRET || "change_me_in_production",
  DB_URL: process.env.DATABASE_URL || "",
};

const REDIS_KEY_PREFIX = "chess-predictor:";

const redisConfig = {
  TOKEN_PREFIX_DEFAULT: "sid-token",
  SESSION_EXP_IN: process.env.SESSION_EXPIRES_IN ? parseInt(process.env.SESSION_EXPIRES_IN) : 604800,
  REDIS_URL: process.env.REDIS_URL!,
  REDIS_KEY_LIMITER: `${REDIS_KEY_PREFIX}limiter:`,
};

export { databaseConfig, redisConfig };
