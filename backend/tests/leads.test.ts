import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createHmac } from "node:crypto";

const state = vi.hoisted(() => ({
  role: "SELLER",
  userId: "11111111-1111-4111-8111-111111111111",
  leads: [] as Array<Record<string, unknown>>,
  failDuplicate: false,
}));

vi.mock("../src/db/pool", () => ({
  checkDatabaseConnection: vi.fn(),
  pool: { query: vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.startsWith("UPDATE sessions s SET")) return { rows: state.role === "NONE" ? [] : [{ id: state.userId, role: state.role, phone_e164: "+15555550101", email: null, name: "Seller" }] };
    if (sql.startsWith("SELECT id,registration_number,status,created_at,updated_at FROM leads")) return { rows: state.leads.filter((lead) => lead.seller_id === params[0]).map(({ seller_id: _seller, ...lead }) => lead) };
    if (sql.startsWith("SELECT id,registration_number,address,latitude,longitude,status,created_at,updated_at FROM leads")) {
      const lead = state.leads.find((row) => row.id === params[0] && row.seller_id === params[1]);
      if (!lead) return { rows: [] };
      const { seller_id: _seller, ...result } = lead;
      return { rows: [result] };
    }
    return { rows: [] };
  }) },
}));

vi.mock("../src/db/transaction", () => ({
  withTransaction: async (callback: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }) => Promise<unknown>) => callback({
    query: async (_sql: string, params: unknown[] = []) => {
      if (state.failDuplicate || state.leads.some((lead) => lead.registration_normalized === params[2] && lead.active)) {
        const error = Object.assign(new Error("duplicate active registration"), { code: "23505" });
        throw error;
      }
      const row = { id: `44444444-4444-4444-8444-${String(state.leads.length + 1).padStart(12, "0")}`, seller_id: params[0], registration_number: params[1], registration_normalized: params[2], address: params[3], latitude: params[4], longitude: params[5], status: "NEW", active: true, created_at: new Date(), updated_at: new Date() };
      state.leads.push(row);
      const { seller_id: _seller, registration_normalized: _normalized, active: _active, updated_at: _updated, ...created } = row;
      return { rows: [created] };
    },
  }),
}));

const { app } = await import("../src/app");
const { env } = await import("../src/config/env");
const token = "synthetic-test-session";
const cookie = `carsdeel_session=${token}`;
const csrf = createHmac("sha256", env.SESSION_SECRET).update(`csrf:${token}`).digest("base64url");

beforeEach(() => { state.role = "SELLER"; state.userId = "11111111-1111-4111-8111-111111111111"; state.leads = []; state.failDuplicate = false; });

describe("seller leads API", () => {
  it.each([
    { registrationNumber: "KA 01 AB 1234", address: "Synthetic test address" },
    { registrationNumber: "KA 02 CD 5678", latitude: 12.9716, longitude: 77.5946 },
  ])("creates a lead with a supported location", async (body) => {
    const response = await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send(body);
    expect(response.status).toBe(201);
    expect(response.body.data.lead.status).toBe("NEW");
  });

  it("rejects normalized duplicate active registrations", async () => {
    await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send({ registrationNumber: "KA 01 AB 1234", address: "Synthetic address" });
    const duplicate = await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send({ registrationNumber: "KA01AB1234", address: "Another synthetic address" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("ACTIVE_REGISTRATION_EXISTS");
  });

  it("validates registration and requires address or a coordinate pair", async () => {
    const missingLocation = await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send({ registrationNumber: "KA01AB1234" });
    expect(missingLocation.status).toBe(422);
    const halfGps = await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send({ registrationNumber: "KA01AB1234", latitude: 12.9 });
    expect(halfGps.status).toBe(422);
  });

  it("lists and returns only the authenticated seller's leads", async () => {
    const created = await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send({ registrationNumber: "KA01AB1234", address: "Synthetic address" });
    const id = created.body.data.lead.id;
    expect((await request(app).get("/api/v1/leads").set("Cookie", cookie)).body.data.leads).toHaveLength(1);
    expect((await request(app).get(`/api/v1/leads/${id}`).set("Cookie", cookie)).status).toBe(200);
    state.userId = "22222222-2222-4222-8222-222222222222";
    expect((await request(app).get(`/api/v1/leads/${id}`).set("Cookie", cookie)).status).toBe(404);
  });

  it("denies non-seller and unauthenticated requests and enforces CSRF on creation", async () => {
    state.role = "DEALER";
    expect((await request(app).post("/api/v1/leads").set("Cookie", cookie).set("X-CSRF-Token", csrf).send({ registrationNumber: "KA01AB1234", address: "Synthetic address" })).status).toBe(403);
    expect((await request(app).get("/api/v1/leads").set("Cookie", cookie)).status).toBe(403);
    state.role = "NONE";
    expect((await request(app).get("/api/v1/leads").set("Cookie", cookie)).status).toBe(401);
    state.role = "SELLER";
    expect((await request(app).post("/api/v1/leads").set("Cookie", cookie).send({ registrationNumber: "KA01AB1234", address: "Synthetic address" })).status).toBe(403);
  });
});
