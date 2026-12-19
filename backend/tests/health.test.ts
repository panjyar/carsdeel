import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

vi.mock("../src/db/pool", () => ({
  checkDatabaseConnection: vi.fn(),
}));

import { app } from "../src/app";
import { checkDatabaseConnection } from "../src/db/pool";

const checkDatabase = vi.mocked(checkDatabaseConnection);

afterEach(() => {
  vi.resetAllMocks();
});

describe("health endpoints", () => {
  it("returns process health without requiring the database", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: "ok",
      service: "carsdeel-backend",
    });
    expect(response.body.data.timestamp).toEqual(expect.any(String));
    expect(checkDatabase).not.toHaveBeenCalled();
  });

  it("returns ready when the database check succeeds", async () => {
    checkDatabase.mockResolvedValueOnce();

    const response = await request(app).get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: { status: "ready", database: "connected" },
    });
  });

  it("returns 503 when the database check fails", async () => {
    checkDatabase.mockRejectedValueOnce(new Error("database unavailable"));

    const response = await request(app).get("/api/v1/health/ready");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Database is unavailable",
      },
    });
  });
});
