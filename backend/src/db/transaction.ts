
import type { PoolClient } from "pg";
import { pool } from "./pool";
import { logger } from "../common/logger";

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  let discardClient = false;

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      discardClient = true;

      logger.error(
        { err: rollbackError },
        "Transaction rollback failed"
      );
    }

    throw error;
  } finally {
    client.release(discardClient);
  }
}
