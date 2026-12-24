import { createHmac, createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import argon2 from "argon2";
import { pool } from "../../db/pool";
import { withTransaction } from "../../db/transaction";
import { env } from "../../config/env";

type Principal = { id: string; role: "SELLER" | "DEALER" | "ADMIN"; phone: string | null; email: string | null; name: string | null };
declare global { namespace Express { interface Request { principal?: Principal; sessionToken?: string } } }

const otpRequestSchema = z.object({ phone: z.string().trim().regex(/^\+[1-9]\d{1,14}$/), role: z.enum(["SELLER", "DEALER"]) });
const otpVerifySchema = z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/), name: z.string().trim().min(1).max(150).optional() });
const otpVerifyProfileSchema = otpVerifySchema.extend({
  dealershipName: z.string().trim().min(1).max(200).optional(),
  businessAddress: z.string().trim().min(1).max(2000).optional(),
  email: z.string().trim().email().max(254).optional(),
});
const profileSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  dealershipName: z.string().trim().min(1).max(200).optional(),
  businessAddress: z.string().trim().min(1).max(2000).optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one profile field is required");
const termsSchema = z.object({ version: z.string().trim().min(1).max(50) });
const adminLoginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200) });
const buckets = new Map<string, { count: number; reset: number }>();
const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_MS = 5 * 60 * 1000;
const IDLE_MS = 24 * 60 * 60 * 1000;
const ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000;
const COOKIE = "carsdeel_session";

function limited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) for (const [bucketKey, bucket] of buckets) if (bucket.reset <= now) buckets.delete(bucketKey);
  const current = buckets.get(key);
  if (!current || current.reset <= now) { buckets.set(key, { count: 1, reset: now + windowMs }); return false; }
  current.count += 1;
  return current.count > limit;
}

function configuredAccounts(): Set<string> {
  return new Set(env.TEST_ACCOUNT_ALLOWLIST.split(",").map((item) => item.trim()).filter(Boolean));
}
function codeHash(code: string): string { return createHmac("sha256", env.OTP_HASH_KEY).update(code).digest("hex"); }
function tokenHash(token: string): string { return createHash("sha256").update(token).digest("hex"); }
function csrfFor(token: string): string { return createHmac("sha256", env.SESSION_SECRET).update(`csrf:${token}`).digest("base64url"); }
function safeEqual(a: string, b: string): boolean {
  const aa = Buffer.from(a); const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
function fail(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message, ...(res.locals?.requestId ? { requestId: res.locals.requestId } : {}) } });
}
function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE, token, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/api/v1", maxAge: IDLE_MS });
}
function sessionCookie(req: Request): string | undefined {
  const value = req.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!value) return undefined;
  try { return decodeURIComponent(value); } catch { return undefined; }
}
async function createSession(userId: string, role: Principal["role"], res: Response): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const absoluteMs = role === "ADMIN" ? 8 * 60 * 60 * 1000 : ABSOLUTE_MS;
  const idleMs = role === "ADMIN" ? 8 * 60 * 60 * 1000 : IDLE_MS;
  await pool.query("INSERT INTO sessions (id_hash,user_id,expires_at,absolute_expires_at) VALUES ($1,$2,now()+($3 * interval '1 millisecond'),now()+($4 * interval '1 millisecond'))", [tokenHash(token), userId, idleMs, absoluteMs]);
  setSessionCookie(res, token);
  return token;
}

export const authRouter = Router();

authRouter.post("/otp/request", async (req, res, next) => {
  try {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "A valid E.164 phone and role are required");
    const { phone, role } = parsed.data;
    const account = `${phone}:${role}`;
    if (env.OTP_TEST_MODE !== "true" || !configuredAccounts().has(account)) return fail(res, 403, "TEST_ACCOUNT_NOT_ALLOWED", "This test account is not enabled");
    const ip = req.ip ?? "unknown";
    if (limited(`otp-ip:${ip}`, 20, 60 * 60 * 1000) || limited(`otp-phone:${account}`, 5, 15 * 60 * 1000)) return fail(res, 429, "RATE_LIMITED", "Too many authentication attempts");
    const existing = await pool.query("SELECT role FROM users WHERE phone_e164=$1", [phone]);
    if (existing.rows[0] && existing.rows[0].role !== role) return fail(res, 409, "PHONE_ROLE_CONFLICT", "This phone number is registered for a different role");
    await pool.query("UPDATE otp_challenges SET consumed_at=now() WHERE phone=$1 AND role=$2 AND consumed_at IS NULL", [phone, role]);
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const challenge = await pool.query("INSERT INTO otp_challenges(phone,role,purpose,code_hash,expires_at) VALUES ($1,$2,$3,$4,now()+($5 * interval '1 millisecond')) RETURNING id,expires_at", [phone, role, existing.rows[0] ? "LOGIN" : "REGISTER", codeHash(code), OTP_TTL_MS]);
    res.status(201).json({ data: { challengeId: challenge.rows[0].id, expiresAt: challenge.rows[0].expires_at, ...(env.NODE_ENV !== "production" && env.OTP_TEST_MODE === "true" ? { testCode: code } : {}) } });
  } catch (error) { next(error); }
});

authRouter.post("/otp/verify", async (req, res, next) => {
  try {
    const parsed = otpVerifyProfileSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "A challenge ID and six-digit code are required");
    if (limited(`verify-ip:${req.ip ?? "unknown"}`, 30, 15 * 60 * 1000)) return fail(res, 429, "RATE_LIMITED", "Too many authentication attempts");
    const result = await withTransaction(async (client) => {
      const q = await client.query("SELECT id,phone,role,purpose,code_hash,attempts,expires_at,consumed_at FROM otp_challenges WHERE id=$1 FOR UPDATE", [parsed.data.challengeId]);
      const challenge = q.rows[0];
      if (!challenge || challenge.consumed_at || challenge.expires_at <= new Date() || challenge.attempts >= MAX_OTP_ATTEMPTS) return { error: "OTP_INVALID" as const };
      if (!safeEqual(challenge.code_hash, codeHash(parsed.data.code))) {
        await client.query("UPDATE otp_challenges SET attempts=attempts+1 WHERE id=$1", [challenge.id]);
        return { error: "OTP_INVALID" as const };
      }
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [challenge.phone]);
      const found = await client.query("SELECT id,role,phone_e164,email,name FROM users WHERE phone_e164=$1 FOR UPDATE", [challenge.phone]);
      let user = found.rows[0];
      if (user && user.role !== challenge.role) return { error: "PHONE_ROLE_CONFLICT" as const };
      if (!user) {
        if (challenge.role === "SELLER" && !parsed.data.name) return { error: "NAME_REQUIRED" as const };
        if (challenge.role === "DEALER" && (!parsed.data.dealershipName || !parsed.data.businessAddress)) return { error: "DEALER_PROFILE_REQUIRED" as const };
        const created = await client.query("INSERT INTO users(role,phone_e164,name,email) VALUES ($1,$2,$3,$4) RETURNING id,role,phone_e164,email,name", [challenge.role, challenge.phone, parsed.data.name ?? null, parsed.data.email || null]);
        user = created.rows[0];
        if (challenge.role === "DEALER") {
          await client.query("INSERT INTO dealer_profiles(user_id,dealership_name,business_address) VALUES ($1,$2,$3)", [user.id, parsed.data.dealershipName, parsed.data.businessAddress]);
          await client.query("INSERT INTO verification_records(dealer_id,status,synthetic) VALUES ($1,'PENDING',true)", [user.id]);
        }
      }
      await client.query("UPDATE otp_challenges SET consumed_at=now() WHERE id=$1", [challenge.id]);
      return { user };
    });
    if ("error" in result) {
      const conflict = result.error === "PHONE_ROLE_CONFLICT";
      const missingName = result.error === "NAME_REQUIRED";
      return fail(res, conflict ? 409 : missingName ? 422 : 401, conflict ? "PHONE_ROLE_CONFLICT" : missingName ? "NAME_REQUIRED" : "OTP_INVALID", missingName ? "Seller name is required" : "Authentication failed");
    }
    const token = await createSession(result.user.id, result.user.role, res);
    const dealer = result.user.role === "DEALER" ? await pool.query("SELECT dealership_name,business_address,verification_status,blocked_at,membership_expires_at FROM dealer_profiles WHERE user_id=$1", [result.user.id]) : undefined;
    const terms = result.user.role === "DEALER" ? await pool.query("SELECT version,accepted_at FROM terms_acceptances WHERE user_id=$1 ORDER BY accepted_at DESC", [result.user.id]) : undefined;
    res.status(200).json({ data: { user: { id: result.user.id, role: result.user.role, phone: result.user.phone_e164, email: result.user.email, name: result.user.name }, profile: result.user.role === "DEALER" ? dealer?.rows[0] ?? null : { name: result.user.name }, termsAccepted: Boolean(terms?.rows.length), csrfToken: csrfFor(token) } });
  } catch (error) { next(error); }
});

authRouter.post("/admin/login", async (req, res, next) => {
  try {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "Email and password are required");
    if (limited(`admin-ip:${req.ip ?? "unknown"}`, 10, 15 * 60 * 1000)) return fail(res, 429, "RATE_LIMITED", "Too many authentication attempts");
    const found = await pool.query("SELECT id,role,email,name,password_hash FROM users WHERE role='ADMIN' AND lower(trim(email))=lower(trim($1))", [parsed.data.email]);
    const user = found.rows[0];
    const valid = user?.password_hash ? await argon2.verify(user.password_hash, parsed.data.password).catch(() => false) : false;
    if (!valid) return fail(res, 401, "INVALID_CREDENTIALS", "Email or password is incorrect");
    const token = await createSession(user.id, "ADMIN", res);
    res.json({ data: { user: { id: user.id, role: user.role, email: user.email, name: user.name }, csrfToken: csrfFor(token) } });
  } catch (error) { next(error); }
});

authRouter.patch("/me/profile", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!req.principal) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    if (req.principal.role === "ADMIN") return fail(res, 403, "FORBIDDEN", "This role cannot update a seller or dealer profile");
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "At least one valid profile field is required");
    const data = parsed.data;
    if (req.principal.role === "SELLER" && (data.dealershipName !== undefined || data.businessAddress !== undefined)) return fail(res, 403, "FORBIDDEN", "Seller accounts cannot update dealer profile fields");
    if (req.principal.role === "DEALER" && data.name !== undefined) return fail(res, 403, "FORBIDDEN", "Dealer accounts cannot update seller name");
    const updated = await withTransaction(async (client) => {
      const user = await client.query("UPDATE users SET email=CASE WHEN $2::boolean THEN NULLIF($3,'') ELSE email END,name=CASE WHEN $4::boolean THEN $5 ELSE name END,updated_at=now() WHERE id=$1 AND role=$6 RETURNING id,role,phone_e164,email,name", [req.principal!.id, data.email !== undefined, data.email ?? null, data.name !== undefined, data.name ?? null, req.principal!.role]);
      if (!user.rows[0]) return undefined;
      let dealerProfile;
      if (req.principal!.role === "DEALER") {
        const profile = await client.query("UPDATE dealer_profiles SET dealership_name=COALESCE($2,dealership_name),business_address=COALESCE($3,business_address),updated_at=now() WHERE user_id=$1 RETURNING dealership_name,business_address,verification_status,blocked_at,membership_expires_at", [req.principal!.id, data.dealershipName ?? null, data.businessAddress ?? null]);
        dealerProfile = profile.rows[0];
      }
      return { user: user.rows[0], profile: dealerProfile ?? { name: user.rows[0].name } };
    });
    if (!updated) return fail(res, 409, "PROFILE_NOT_FOUND", "Profile could not be updated");
    res.json({ data: updated });
  } catch (error) { next(error); }
});

authRouter.post("/me/terms", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!req.principal) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    if (req.principal.role !== "DEALER") return fail(res, 403, "FORBIDDEN", "Only dealers can accept dealer terms");
    const parsed = termsSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "A terms version is required");
    const accepted = await pool.query("INSERT INTO terms_acceptances(user_id,version) VALUES ($1,$2) ON CONFLICT (user_id,version) DO UPDATE SET version=EXCLUDED.version RETURNING version,accepted_at", [req.principal.id, parsed.data.version]);
    res.status(201).json({ data: accepted.rows[0] });
  } catch (error) { next(error); }
});

authRouter.post("/me/dealer-verification/resubmit", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!req.principal) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    if (req.principal.role !== "DEALER") return fail(res, 403, "FORBIDDEN", "Only dealers can resubmit verification");
    const result = await withTransaction(async (client) => {
      const profile = await client.query("SELECT verification_status FROM dealer_profiles WHERE user_id=$1 FOR UPDATE", [req.principal!.id]);
      if (!profile.rows[0]) return { missing: true as const };
      if (profile.rows[0].verification_status !== "REJECTED") return { invalid: true as const };
      await client.query("UPDATE dealer_profiles SET verification_status='PENDING',updated_at=now() WHERE user_id=$1", [req.principal!.id]);
      await client.query("INSERT INTO verification_records(dealer_id,status,synthetic) VALUES ($1,'PENDING',true)", [req.principal!.id]);
      return { status: "PENDING" as const };
    });
    if ("missing" in result) return fail(res, 404, "DEALER_PROFILE_NOT_FOUND", "Dealer profile not found");
    if ("invalid" in result) return fail(res, 409, "VERIFICATION_NOT_REJECTED", "Only rejected verification can be resubmitted");
    res.status(202).json({ data: { verificationStatus: result.status } });
  } catch (error) { return next(error); }
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  if (!req.principal || !req.sessionToken) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
  try {
    const profile = req.principal!.role === "DEALER"
      ? await pool.query("SELECT dealership_name,business_address,verification_status,blocked_at,membership_expires_at FROM dealer_profiles WHERE user_id=$1", [req.principal!.id])
      : undefined;
    const terms = req.principal!.role === "DEALER"
      ? await pool.query("SELECT version,accepted_at FROM terms_acceptances WHERE user_id=$1 ORDER BY accepted_at DESC", [req.principal!.id])
      : undefined;
    res.json({ data: { user: req.principal, profile: profile ? profile.rows[0] ?? null : { name: req.principal!.name }, termsAccepted: Boolean(terms?.rows.length), csrfToken: csrfFor(req.sessionToken!) } });
  } catch (error) { next(error); }
});

authRouter.post("/logout", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!req.principal || !req.sessionToken) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    await pool.query("UPDATE sessions SET revoked_at=now() WHERE id_hash=$1 AND revoked_at IS NULL", [tokenHash(req.sessionToken)]);
    res.clearCookie(COOKIE, { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/api/v1" });
    res.status(204).end();
  } catch (error) { next(error); }
});

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = sessionCookie(req);
    if (!token) return next();
    const found = await pool.query("UPDATE sessions s SET last_seen_at=now(),expires_at=LEAST(now()+($2 * interval '1 millisecond'),s.absolute_expires_at) FROM users u WHERE s.id_hash=$1 AND s.user_id=u.id AND s.revoked_at IS NULL AND s.expires_at>now() AND s.absolute_expires_at>now() RETURNING u.id,u.role,u.phone_e164,u.email,u.name", [tokenHash(token), IDLE_MS]);
    if (found.rows[0]) { req.principal = { id: found.rows[0].id, role: found.rows[0].role, phone: found.rows[0].phone_e164, email: found.rows[0].email, name: found.rows[0].name }; req.sessionToken = token; }
    next();
  } catch (error) { next(error); }
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (!["POST","PUT","PATCH","DELETE"].includes(req.method) || !req.principal) return next();
  const origin = req.get("origin");
  const token = req.get("x-csrf-token");
  if (origin && origin !== env.CORS_ORIGIN) { fail(res, 403, "CSRF_REJECTED", "Request origin is not allowed"); return; }
  if (!req.sessionToken || !token || !safeEqual(token, csrfFor(req.sessionToken))) { fail(res, 403, "CSRF_REJECTED", "CSRF token is invalid"); return; }
  next();
}

export function requireRole(...roles: Principal["role"][]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.principal) { fail(res, 401, "UNAUTHENTICATED", "Authentication required"); return; }
    if (!roles.includes(req.principal.role)) { fail(res, 403, "FORBIDDEN", "This role cannot access the resource"); return; }
    next();
  };
}

export async function provisionAdmin(email: string, password: string): Promise<void> {
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  await pool.query("INSERT INTO users(role,email,password_hash) VALUES ('ADMIN',$1,$2)", [email.trim(), hash]);
}
