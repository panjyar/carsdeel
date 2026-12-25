
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";

import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";

import { env } from "./config/env";
import { logger } from "./common/logger";
import { checkDatabaseConnection } from "./db/pool";
import { authRouter, authenticate, csrfProtection } from "./modules/auth/auth.routes";
import { leadsRouter } from "./modules/leads/leads.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { vehiclesRouter } from "./modules/vehicles/vehicles.routes";

export const app = express();

app.disable("x-powered-by");

app.use(
  pinoHttp({
    logger,
    genReqId: () => randomUUID(),
    serializers: {
      req: (req) => ({
        id: req.id,
        method: req.method,
        url: req.url,
        remoteAddress: req.remoteAddress,
      }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customSuccessMessage: (req, res) =>
      `${req.method} ${req.url} completed (${res.statusCode})`,
    customErrorMessage: (req, res, error) =>
      `${req.method} ${req.url} failed (${res.statusCode}): ${error.message}`,
  })
);

app.use((req, res, next) => {
  res.locals.requestId = req.id;
  next();
});

app.use(helmet());

app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  })
);

app.use(express.json({ limit: "100kb" }));
app.use("/api/v1/admin/media/uploads/:uploadId/content", express.raw({ type: "application/octet-stream", limit: "10mb" }));

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/leads", leadsRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/admin", vehiclesRouter);
app.use("/api/v1", authenticate);
app.use("/api/v1", csrfProtection);

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    data: {
      status: "ok",
      service: "carsdeel-backend",
      timestamp: new Date().toISOString(),
    },
  });
});

app.get("/api/v1/health/ready", async (_req, res) => {
  try {
    await checkDatabaseConnection();

    res.status(200).json({
      data: {
        status: "ready",
        database: "connected",
      },
    });
  } catch (error) {
    logger.error({ err: error }, "Database readiness check failed");

    res.status(503).json({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Database is unavailable",
      },
    });
  }
});

app.use((req, res) => {
  res.status(404).json({
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "The requested endpoint does not exist",
      requestId: req.id,
    },
  });
});

app.use(
  (
    error: Error & { status?: number },
    req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    logger.error({ err: error, requestId: req.id }, "Request failed");

    const status =
      error.status === 400 || error.status === 413
        ? error.status
        : 500;

    res.status(status).json({
      error: {
        code:
          status === 400
            ? "INVALID_REQUEST"
            : status === 413
              ? "PAYLOAD_TOO_LARGE"
              : "INTERNAL_SERVER_ERROR",

        message:
          status === 500
            ? "An unexpected error occurred"
            : "Invalid request payload",

        requestId: req.id,
      },
    });
  }
);
