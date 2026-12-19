
import "dotenv/config";
import { z } from "zod";
import { randomBytes } from "node:crypto";

const runtimeSecret = () => randomBytes(32).toString("hex");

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

  SESSION_SECRET: z.string().min(32).default(runtimeSecret),
  OTP_HASH_KEY: z.string().min(32).default(runtimeSecret),
  TEST_ACCOUNT_ALLOWLIST: z.string().default(""),
  OTP_TEST_MODE: z.enum(["true", "false"]).default("true"),
}).superRefine((value, context) => {
  if (value.NODE_ENV === "production" && (!process.env.SESSION_SECRET || !process.env.OTP_HASH_KEY)) {
    context.addIssue({ code: "custom", message: "SESSION_SECRET and OTP_HASH_KEY must be configured in production" });
  }
  if (value.NODE_ENV === "production" && value.OTP_TEST_MODE !== "false") {
    context.addIssue({ code: "custom", message: "OTP_TEST_MODE must be false in production" });
  }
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
