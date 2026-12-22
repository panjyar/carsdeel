
import pino from "pino";
import { env } from "../config/env";

export const logger = pino({
  level: env.LOG_LEVEL,

  // Keep local development logs readable while preserving structured JSON in production.
  ...(env.NODE_ENV !== "production"
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
            ignore: "pid,hostname",
            singleLine: true,
          },
        },
      }
    : {}),

  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers.set-cookie",
    "password",
    "otp",
    "token",
    "code",
  ],
});
