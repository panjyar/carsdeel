import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createHmac } from "node:crypto";

vi.stubEnv("NODE_ENV", "test");
vi.stubEnv("LOG_LEVEL", "silent");

const state = vi.hoisted(() => ({ role: "ADMIN", leadStatus: "NEW", blocked: false, verification: "PENDING", appointments: new Map<string, any>() }));

vi.mock("../src/db/pool", () => ({
  checkDatabaseConnection: vi.fn(),
  pool: { query: vi.fn(async (sql: string) => {
    if (sql.startsWith("UPDATE sessions s SET")) return { rows: state.role === "NONE" ? [] : [{ id: "33333333-3333-4333-8333-333333333333", role: state.role, phone_e164: null, email: "admin@example.test", name: "Admin" }] };
    if (sql.startsWith("SELECT u.id,u.phone_e164")) return { rows: [] };
    return { rows: [] };
  }) },
}));

vi.mock("../src/db/transaction", () => ({ withTransaction: async (callback: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }) => Promise<unknown>) => callback({ query: async (sql, params = []) => {
  if (sql.startsWith("SELECT verification_status FROM dealer_profiles")) return { rows: [{ verification_status: state.verification }] };
  if (sql.startsWith("UPDATE dealer_profiles SET verification_status")) { state.verification = String(params[1]); return { rows: [{ user_id: params[0], verification_status: state.verification }] }; }
  if (sql.startsWith("SELECT blocked_at,blocked_reason")) return { rows: [{ blocked_at: state.blocked ? new Date() : null, blocked_reason: state.blocked ? "prior" : null }] };
  if (sql.startsWith("UPDATE dealer_profiles SET blocked_at")) { state.blocked = Boolean(params[1]); return { rows: [{ user_id: params[0], blocked_at: state.blocked ? new Date() : null, blocked_reason: state.blocked ? params[2] : null }] }; }
  if (sql.startsWith("SELECT status,active FROM leads")) return { rows: [{ status: state.leadStatus, active: true }] };
  if (sql.startsWith("UPDATE leads SET status='VISIT_SCHEDULED'")) { state.leadStatus = "VISIT_SCHEDULED"; return { rows: [] }; }
  if (sql.startsWith("UPDATE leads SET status=")) { state.leadStatus = String(params[1]); return { rows: [{ id: params[0], status: state.leadStatus, active: params[2], updated_at: new Date() }] }; }
  if (sql.startsWith("SELECT status FROM leads")) return { rows: [{ status: state.leadStatus }] };
  if (sql.startsWith("INSERT INTO appointments")) { const row = { id: "55555555-5555-4555-8555-555555555555", lead_id: params[0], scheduled_at: params[1], status: "SCHEDULED", notes: params[2] }; state.appointments.set(row.id, row); return { rows: [row] }; }
  if (sql.startsWith("SELECT id,lead_id,scheduled_at,status,notes FROM appointments")) { const row = state.appointments.get(params[0]); return { rows: row ? [{ ...row }] : [] }; }
  if (sql.startsWith("UPDATE appointments SET")) { const row = state.appointments.get(params[0]); Object.assign(row, { scheduled_at: params[1] ?? row.scheduled_at, status: params[2] ?? row.status, notes: params[3] ?? row.notes }); return { rows: [{ ...row, updated_at: new Date() }] }; }
  return { rows: [] };
} }) }));

const { app } = await import("../src/app");
const { env } = await import("../src/config/env");
const token = "admin-test-session";
const cookie = `carsdeel_session=${token}`;
const csrf = createHmac("sha256", env.SESSION_SECRET).update(`csrf:${token}`).digest("base64url");
const dealerId = "22222222-2222-4222-8222-222222222222";
const leadId = "44444444-4444-4444-8444-444444444444";
const headers = { Cookie: cookie, "X-CSRF-Token": csrf };

beforeEach(() => { state.role = "ADMIN"; state.leadStatus = "NEW"; state.blocked = false; state.verification = "PENDING"; state.appointments.clear(); });

describe("admin dealer and inspection APIs", () => {
  it("enforces admin role and records dealer review and block state", async () => {
    state.role = "SELLER";
    expect((await request(app).get("/api/v1/admin/dealers").set("Cookie", cookie)).status).toBe(403);
    state.role = "ADMIN";
    expect((await request(app).post(`/api/v1/admin/dealers/${dealerId}/review`).set(headers).send({ decision: "REJECTED", reason: "Synthetic review rejection" })).status).toBe(200);
    expect(state.verification).toBe("REJECTED");
    expect((await request(app).post(`/api/v1/admin/dealers/${dealerId}/block`).set(headers).send({ blocked: true, reason: "Synthetic test block" })).status).toBe(200);
    expect(state.blocked).toBe(true);
    expect((await request(app).post(`/api/v1/admin/dealers/${dealerId}/block`).set(headers).send({ blocked: false })).status).toBe(200);
    expect(state.blocked).toBe(false);
  });

  it("allows forward lead transitions and rejects an invalid jump", async () => {
    const advanced = await request(app).patch(`/api/v1/admin/leads/${leadId}/status`).set(headers).send({ status: "CONTACTED" });
    expect(advanced.status).toBe(200);
    const invalid = await request(app).patch(`/api/v1/admin/leads/${leadId}/status`).set(headers).send({ status: "SOLD" });
    expect(invalid.status).toBe(409);
  });

  it("schedules and reschedules appointments while preserving scheduled lead status", async () => {
    const appointment = await request(app).post(`/api/v1/admin/leads/${leadId}/appointments`).set(headers).send({ scheduledAt: "2099-05-01T09:00:00.000Z", notes: "Synthetic inspection" });
    expect(appointment.status).toBe(201);
    const moved = await request(app).patch(`/api/v1/admin/appointments/${appointment.body.data.appointment.id}`).set(headers).send({ scheduledAt: "2099-05-02T09:00:00.000Z" });
    expect(moved.status).toBe(200);
    expect(state.leadStatus).toBe("VISIT_SCHEDULED");
  });
});
