import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createHmac } from "node:crypto";
import argon2 from "argon2";

vi.stubEnv("NODE_ENV", "test");
vi.stubEnv("OTP_TEST_MODE", "true");
vi.stubEnv("LOG_LEVEL", "silent");
vi.stubEnv("TEST_ACCOUNT_ALLOWLIST", Array.from({ length: 50 }, (_, index) => `+1555555${String(101 + index).padStart(4, "0")}:SELLER`).join(",") + ",+15555550101:DEALER,+15555550101:SELLER,+15555550102:DEALER");

const state = vi.hoisted(() => ({
  challenge: undefined as Record<string, any> | undefined,
  user: undefined as Record<string, any> | undefined,
  session: false,
  existingRole: undefined as string | undefined,
  phoneCounter: 100,
  dealerProfile: undefined as Record<string, any> | undefined,
  acceptedTerms: [] as Array<{ version: string; accepted_at: Date }>,
}));

vi.mock("../src/db/pool", () => ({
  checkDatabaseConnection: vi.fn(),
  pool: { query: vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.startsWith("SELECT role FROM users WHERE phone_e164")) return { rows: state.existingRole ? [{ role: state.existingRole }] : [] };
    if (sql.startsWith("UPDATE otp_challenges SET consumed_at")) return { rows: [] };
    if (sql.startsWith("INSERT INTO otp_challenges")) {
      state.challenge = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", phone: params[0], role: params[1], purpose: "REGISTER", code_hash: params[3], attempts: 0, expires_at: new Date(Date.now() + 300_000), consumed_at: null };
      return { rows: [{ id: state.challenge.id, expires_at: state.challenge.expires_at }] };
    }
    if (sql.startsWith("INSERT INTO sessions")) { state.session = true; return { rows: [] }; }
    if (sql.startsWith("SELECT dealership_name,business_address,verification_status,blocked_at,membership_expires_at")) return { rows: state.dealerProfile ? [{ ...state.dealerProfile }] : [] };
    if (sql.startsWith("SELECT version,accepted_at FROM terms_acceptances")) return { rows: state.acceptedTerms };
    if (sql.startsWith("INSERT INTO terms_acceptances")) { const entry = { version: String(params[1]), accepted_at: new Date() }; state.acceptedTerms = [entry]; return { rows: [entry] }; }
    if (sql.startsWith("UPDATE dealer_profiles SET dealership_name=")) { state.dealerProfile = { ...(state.dealerProfile ?? {}), dealership_name: params[1] ?? state.dealerProfile?.dealership_name, business_address: params[2] ?? state.dealerProfile?.business_address, verification_status: "PENDING", blocked_at: null, membership_expires_at: null }; return { rows: [state.dealerProfile] }; }
    if (sql.startsWith("UPDATE sessions s SET")) return { rows: state.session && !sql.includes("revoked_at=now()") ? [{ id: state.user?.id, role: state.user?.role, phone_e164: state.user?.phone_e164, email: state.user?.email ?? null, name: state.user?.name ?? null }] : [] };
    if (sql.startsWith("UPDATE sessions SET revoked_at")) { state.session = false; return { rows: [] }; }
    if (sql.startsWith("SELECT id,role,email,name,password_hash")) return { rows: state.user?.role === "ADMIN" ? [{ ...state.user, password_hash: state.user.password_hash }] : [] };
    return { rows: [] };
  }) },
}));

let txQueue = Promise.resolve();
vi.mock("../src/db/transaction", () => ({
  withTransaction: async (callback: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }) => Promise<unknown>) => {
    let unlock!: () => void;
    const previous = txQueue;
    txQueue = new Promise<void>((resolve) => { unlock = resolve; });
    await previous;
    try {
      return await callback({ query: async (sql: string, params: unknown[] = []) => {
        if (sql.startsWith("SELECT id,phone,role,purpose,code_hash,attempts")) return { rows: state.challenge ? [{ ...state.challenge }] : [] };
        if (sql.startsWith("UPDATE otp_challenges SET attempts")) { if (state.challenge) state.challenge.attempts += 1; return { rows: [] }; }
        if (sql.startsWith("SELECT id,role,phone_e164,email,name FROM users")) return { rows: state.user?.phone_e164 === params[0] ? [{ ...state.user }] : [] };
        if (sql.startsWith("INSERT INTO users")) {
          state.user = { id: "11111111-1111-4111-8111-111111111111", role: params[0], phone_e164: params[1], name: params[2], email: params[3] ?? null };
          return { rows: [{ ...state.user }] };
        }
        if (sql.startsWith("INSERT INTO dealer_profiles")) { state.dealerProfile = { dealership_name: params[1], business_address: params[2], verification_status: "PENDING", blocked_at: null, membership_expires_at: null }; return { rows: [] }; }
        if (sql.startsWith("INSERT INTO verification_records")) return { rows: [] };
        if (sql.startsWith("UPDATE users SET email=")) return { rows: [{ id: params[0], role: params[5], phone_e164: state.user?.phone_e164 ?? "+15555550102", email: state.user?.email ?? null, name: state.user?.name ?? null }] };
        if (sql.startsWith("UPDATE dealer_profiles SET dealership_name=")) { state.dealerProfile = { ...(state.dealerProfile ?? {}), dealership_name: params[1] ?? state.dealerProfile?.dealership_name, business_address: params[2] ?? state.dealerProfile?.business_address, verification_status: "PENDING", blocked_at: null, membership_expires_at: null }; return { rows: [state.dealerProfile] }; }
        if (sql.startsWith("UPDATE otp_challenges SET consumed_at")) { if (state.challenge) state.challenge.consumed_at = new Date(); return { rows: [] }; }
        return { rows: [] };
      } });
    } finally { unlock(); }
  },
}));

const { app } = await import("../src/app");
const { requireRole } = await import("../src/modules/auth/auth.routes");
const { env } = await import("../src/config/env");
const otpHash = (code: string) => createHmac("sha256", env.OTP_HASH_KEY).update(code).digest("hex");

beforeEach(() => {
  state.challenge = undefined; state.user = undefined; state.session = false; state.existingRole = undefined; state.dealerProfile = undefined; state.acceptedTerms = [];
});

describe("authentication API", () => {
  async function requestOtp(role: "SELLER" | "DEALER" = "SELLER", phone = "+15555550101") {
    if (phone === "+15555550101") { state.phoneCounter += 1; phone = `+1555555${String(state.phoneCounter).padStart(4, "0")}`; }
    const response = await request(app).post("/api/v1/auth/otp/request").send({ phone, role });
    return { response, code: response.body.data?.testCode as string };
  }

  it.each(["SELLER", "DEALER"] as const)("authenticates a synthetic %s account", async (role) => {
    const { response: issued, code } = await requestOtp(role);
    expect(issued.status).toBe(201);
    expect(code).toMatch(/^\d{6}$/);
    state.challenge!.code_hash = otpHash(code);
    const verified = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code, ...(role === "SELLER" ? { name: "Test Seller" } : { dealershipName: "Synthetic Motors", businessAddress: "Test address" }) });
    expect(verified.status).toBe(200);
    expect(verified.body.data.user.role).toBe(role);
    if (role === "DEALER") expect(verified.body.data.profile.verification_status).toBe("PENDING");
    expect(verified.headers["set-cookie"][0]).toContain("HttpOnly");
  });

  it("persists failed OTP attempts and exhausts after five", async () => {
    const { code } = await requestOtp();
    state.challenge!.code_hash = otpHash(code);
    state.challenge!.attempts = 4;
    const bad = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code: "000000", name: "Seller" });
    expect(bad.status).toBe(401);
    expect(state.challenge!.attempts).toBe(5);
    const later = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code, name: "Seller" });
    expect(later.status).toBe(401);
  });

  it("rejects expired challenges and prevents concurrent OTP replay", async () => {
    const { code } = await requestOtp();
    state.challenge!.code_hash = otpHash(code);
    const pair = { challengeId: state.challenge!.id, code, name: "Seller" };
    const responses = await Promise.all([request(app).post("/api/v1/auth/otp/verify").send(pair), request(app).post("/api/v1/auth/otp/verify").send(pair)]);
    expect(responses.map((item) => item.status).sort()).toEqual([200, 401]);
    state.challenge!.consumed_at = null; state.challenge!.expires_at = new Date(Date.now() - 1000);
    const expired = await request(app).post("/api/v1/auth/otp/verify").send(pair);
    expect(expired.status).toBe(401);
  });

  it("rejects duplicate phone role conflicts and seller registration without a name", async () => {
    state.existingRole = "DEALER";
    expect((await requestOtp("SELLER")).response.status).toBe(409);
    state.existingRole = undefined;
    const { code } = await requestOtp(); state.challenge!.code_hash = otpHash(code);
    const result = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code });
    expect(result.status).toBe(422);
  });

  it("rejects synthetic phone numbers absent from the allowlist", async () => {
    const result = await request(app).post("/api/v1/auth/otp/request").send({ phone: "+15555559999", role: "SELLER" });
    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe("TEST_ACCOUNT_NOT_ALLOWED");
  });

  it("requires an authenticated session for /me and revokes a session on logout", async () => {
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
    const { code } = await requestOtp(); state.challenge!.code_hash = otpHash(code);
    const login = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code, name: "Seller" });
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    const me = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
    expect(me.body.data.csrfToken).toBe(login.body.data.csrfToken);
    const logout = await request(app).post("/api/v1/auth/logout").set("Cookie", cookie).set("X-CSRF-Token", login.body.data.csrfToken);
    expect(logout.status).toBe(204);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).status).toBe(401);
  });

  it("rejects logout without a valid CSRF token", async () => {
    const { code } = await requestOtp(); state.challenge!.code_hash = otpHash(code);
    const login = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code, name: "Seller" });
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    expect((await request(app).post("/api/v1/auth/logout").set("Cookie", cookie)).status).toBe(403);
  });

  it("creates a pending dealer profile, isolates profile fields by role, and accepts dealer terms", async () => {
    const { code } = await requestOtp("DEALER", "+15555550102"); state.challenge!.code_hash = otpHash(code);
    const login = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code, dealershipName: "Synthetic Motors", businessAddress: "Test address" });
    expect(login.status).toBe(200);
    state.user = { id: login.body.data.user.id, role: "DEALER", phone_e164: login.body.data.user.phone, email: null, name: null };
    expect(login.body.data.profile.verification_status).toBe("PENDING");
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    const updated = await request(app).patch("/api/v1/auth/me/profile").set("Cookie", cookie).set("X-CSRF-Token", login.body.data.csrfToken).send({ dealershipName: "Updated Motors", businessAddress: "New test address" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.profile.dealership_name).toBe("Updated Motors");
    const forbiddenName = await request(app).patch("/api/v1/auth/me/profile").set("Cookie", cookie).set("X-CSRF-Token", login.body.data.csrfToken).send({ name: "Not allowed" });
    expect(forbiddenName.status).toBe(403);
    const terms = await request(app).post("/api/v1/auth/me/terms").set("Cookie", cookie).set("X-CSRF-Token", login.body.data.csrfToken).send({ version: "dealer-terms-test-v1" });
    expect(terms.status).toBe(201);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", cookie)).body.data.termsAccepted).toBe(true);
  });

  it("prevents sellers and unauthenticated users from accepting dealer terms", async () => {
    expect((await request(app).post("/api/v1/auth/me/terms").send({ version: "terms-v1" })).status).toBe(401);
    const { code } = await requestOtp("SELLER", "+15555550101"); state.challenge!.code_hash = otpHash(code);
    const login = await request(app).post("/api/v1/auth/otp/verify").send({ challengeId: state.challenge!.id, code, name: "Test seller" });
    const cookie = login.headers["set-cookie"][0].split(";")[0];
    expect((await request(app).post("/api/v1/auth/me/terms").set("Cookie", cookie).set("X-CSRF-Token", login.body.data.csrfToken).send({ version: "terms-v1" })).status).toBe(403);
  });

  it("denies a seller from an admin-only route guard", () => {
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();
    requireRole("ADMIN")({ principal: { id: "id", role: "SELLER", phone: null, email: null, name: null } } as any, response as any, next);
    expect(response.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("verifies admin passwords and returns a generic failure for bad credentials", async () => {
    const hash = await argon2.hash("a-correct-long-admin-password", { type: argon2.argon2id });
    state.user = { id: "33333333-3333-4333-8333-333333333333", role: "ADMIN", email: "admin@example.test", name: "Admin", password_hash: hash };
    const success = await request(app).post("/api/v1/auth/admin/login").send({ email: "ADMIN@example.test", password: "a-correct-long-admin-password" });
    expect(success.status).toBe(200);
    const failure = await request(app).post("/api/v1/auth/admin/login").send({ email: "admin@example.test", password: "wrong-password" });
    expect(failure.status).toBe(401);
    expect(failure.body.error.code).toBe("INVALID_CREDENTIALS");
  });
});
