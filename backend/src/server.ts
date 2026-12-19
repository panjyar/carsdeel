
import { createServer } from "node:http";

import { app } from "./app";
import { env } from "./config/env";
import { logger } from "./common/logger";

import {
  checkDatabaseConnection,
  closeDatabaseConnection,
} from "./db/pool";

const server = createServer(app);

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;

  shuttingDown = true;

  logger.info({ signal }, "Graceful shutdown started");

  const timeout = setTimeout(() => {
    logger.error("Graceful shutdown timed out");
    process.exit(1);
  }, 10000);

  timeout.unref();

  server.close(async (error) => {
    try {
      await closeDatabaseConnection();

      clearTimeout(timeout);

      if (error) {
        logger.error({ err: error }, "HTTP shutdown failed");
        process.exit(1);
      }

      logger.info("Application stopped");
      process.exit(0);
    } catch (shutdownError) {
      logger.error({ err: shutdownError }, "Shutdown failed");
      process.exit(1);
    }
  });
}

async function bootstrap(): Promise<void> {
  try {
    await checkDatabaseConnection();

    logger.info("PostgreSQL connected successfully");

    server.on("error", (error) => {
      logger.fatal({ err: error }, "HTTP server failed");
      process.exit(1);
    });

    server.listen(env.PORT, () => {
      logger.info(
        { port: env.PORT },
        "Carsdeel backend is running"
      );
    });
  } catch (error) {
    logger.fatal({ err: error }, "Application startup failed");

    await closeDatabaseConnection().catch(() => undefined);

    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

void bootstrap();
