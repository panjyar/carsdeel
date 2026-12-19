
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  DATABASE_URL: z.string().min(1),

  DB_POOL_MAX: z.coerce.number().int().positive().default(10),

  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),

  CORS_ORIGIN: z.string().url().default("http://localhost:5173"),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  SESSION_SECRET: z.string().min(32),
  OTP_HASH_KEY: z.string().min(32),
  TEST_ACCOUNT_ALLOWLIST: z.string().default(""),
  TEST_OTP_CODE: z.string().regex(/^\\d{6}$/).default("123456"),
  OTP_TEST_MODE: z.enum(["true", "false"]).default("true"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error(
    "Invalid environment configuration:",
    result.error.flatten().fieldErrors
  );

  process.exit(1);
}

export const env = result.data;
