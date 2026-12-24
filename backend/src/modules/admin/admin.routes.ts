import { Router, type Response } from "express";
import { z } from "zod";
import { pool } from "../../db/pool";
import { withTransaction } from "../../db/transaction";
import { authenticate, csrfProtection } from "../auth/auth.routes";

export const adminRouter = Router();
const reviewSchema = z.object({ decision: z.enum(["APPROVED", "REJECTED"]), reason: z.string().trim().min(1).max(1000).optional() }).superRefine((v, c) => { if (v.decision === "REJECTED" && !v.reason) c.addIssue({ code: "custom", message: "Reason is required for rejection" }); });
const blockSchema = z.object({ blocked: z.boolean(), reason: z.string().trim().min(1).max(1000).optional() }).superRefine((v, c) => { if (v.blocked && !v.reason) c.addIssue({ code: "custom", message: "Reason is required when blocking" }); });
const statusSchema = z.object({ status: z.enum(["NEW", "CONTACTED", "VISIT_SCHEDULED", "INSPECTED", "READY_TO_PUBLISH", "PUBLISHED", "AUCTION_COMPLETED", "SOLD", "UNSOLD", "CANCELLED", "REJECTED", "INSPECTION_FAILED"]), reason: z.string().trim().max(1000).optional() });
const appointmentSchema = z.object({ scheduledAt: z.string().datetime(), notes: z.string().trim().max(2000).optional() });
const appointmentUpdateSchema = z.object({ scheduledAt: z.string().datetime().optional(), status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(), notes: z.string().trim().max(2000).optional() }).refine((v) => Object.keys(v).length > 0);

function fail(res: Response, status: number, code: string, message: string) { return res.status(status).json({ error: { code, message } }); }
function adminOnly(req: Parameters<typeof authenticate>[0], res: Response): boolean {
  if (!req.principal) { fail(res, 401, "UNAUTHENTICATED", "Authentication required"); return false; }
  if (req.principal.role !== "ADMIN") { fail(res, 403, "FORBIDDEN", "Admin role required"); return false; }
  return true;
}

adminRouter.get("/dealers", authenticate, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const status = z.enum(["PENDING", "APPROVED", "REJECTED"]).optional().safeParse(req.query.status);
    if (!status.success) return fail(res, 422, "VALIDATION_ERROR", "Invalid dealer status filter");
    const result = await pool.query("SELECT u.id,u.phone_e164,u.email,p.dealership_name,p.business_address,p.verification_status,p.blocked_at,p.blocked_reason,p.membership_expires_at FROM users u JOIN dealer_profiles p ON p.user_id=u.id WHERE ($1::text IS NULL OR p.verification_status=$1) ORDER BY p.created_at DESC", [status.data ?? null]);
    res.json({ data: { dealers: result.rows } });
  } catch (error) { return next(error); }
});

adminRouter.post("/dealers/:dealerId/review", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const id = z.string().uuid().safeParse(req.params.dealerId); const input = reviewSchema.safeParse(req.body);
    if (!id.success || !input.success) return fail(res, 422, "VALIDATION_ERROR", "Dealer ID, decision, and rejection reason are required");
    const updated = await withTransaction(async (client) => {
      const locked = await client.query("SELECT verification_status FROM dealer_profiles WHERE user_id=$1 FOR UPDATE", [id.data]);
      if (!locked.rows[0]) return undefined;
      const dealer = await client.query("UPDATE dealer_profiles SET verification_status=$2,updated_at=now() WHERE user_id=$1 RETURNING user_id,verification_status", [id.data, input.data.decision]);
      await client.query("INSERT INTO verification_records(dealer_id,status,synthetic,reviewer_id,reviewed_at,reason) VALUES ($1,$2,true,$3,now(),$4)", [id.data, input.data.decision, req.principal!.id, input.data.reason ?? null]);
      await client.query("INSERT INTO admin_audit(actor_id,action,entity_type,entity_id,reason,before_redacted,after_redacted) VALUES ($1,$2,'DEALER',$3,$4,$5::jsonb,$6::jsonb)", [req.principal!.id, `DEALER_${input.data.decision}`, id.data, input.data.reason ?? null, JSON.stringify({ verificationStatus: locked.rows[0].verification_status }), JSON.stringify({ verificationStatus: input.data.decision })]);
      return dealer.rows[0];
    });
    if (!updated) return fail(res, 404, "DEALER_NOT_FOUND", "Dealer not found");
    res.json({ data: { dealer: updated } });
  } catch (error) { return next(error); }
});

adminRouter.post("/dealers/:dealerId/block", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const id = z.string().uuid().safeParse(req.params.dealerId); const input = blockSchema.safeParse(req.body);
    if (!id.success || !input.success) return fail(res, 422, "VALIDATION_ERROR", "Dealer ID and block state are required; blocking requires a reason");
    const result = await withTransaction(async (client) => {
      const before = await client.query("SELECT blocked_at,blocked_reason FROM dealer_profiles WHERE user_id=$1 FOR UPDATE", [id.data]);
      if (!before.rows[0]) return undefined;
      const dealer = await client.query("UPDATE dealer_profiles SET blocked_at=CASE WHEN $2 THEN now() ELSE NULL END,blocked_reason=CASE WHEN $2 THEN $3 ELSE NULL END,updated_at=now() WHERE user_id=$1 RETURNING user_id,blocked_at,blocked_reason", [id.data, input.data.blocked, input.data.reason ?? null]);
      await client.query("INSERT INTO admin_audit(actor_id,action,entity_type,entity_id,reason,before_redacted,after_redacted) VALUES ($1,$2,'DEALER',$3,$4,$5::jsonb,$6::jsonb)", [req.principal!.id, input.data.blocked ? "DEALER_BLOCKED" : "DEALER_UNBLOCKED", id.data, input.data.reason ?? null, JSON.stringify(before.rows[0]), JSON.stringify(dealer.rows[0])]);
      return dealer.rows[0];
    });
    if (!result) return fail(res, 404, "DEALER_NOT_FOUND", "Dealer not found");
    res.json({ data: { dealer: result } });
  } catch (error) { return next(error); }
});

adminRouter.get("/leads", authenticate, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const result = await pool.query("SELECT l.id,l.registration_number,l.address,l.latitude,l.longitude,l.status,l.created_at,l.updated_at,u.id AS seller_id,u.name AS seller_name,u.phone_e164 AS seller_phone FROM leads l JOIN users u ON u.id=l.seller_id ORDER BY l.created_at DESC,l.id DESC");
    res.json({ data: { leads: result.rows } });
  } catch (error) { return next(error); }
});

adminRouter.patch("/leads/:leadId/status", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const id = z.string().uuid().safeParse(req.params.leadId); const input = statusSchema.safeParse(req.body);
    if (!id.success || !input.success) return fail(res, 422, "VALIDATION_ERROR", "Lead ID and a valid status are required");
    const result = await withTransaction(async (client) => {
      const before = await client.query("SELECT status,active FROM leads WHERE id=$1 FOR UPDATE", [id.data]);
      if (!before.rows[0]) return undefined;
      const allowed: Record<string, string[]> = { NEW: ["CONTACTED", "REJECTED", "CANCELLED"], CONTACTED: ["VISIT_SCHEDULED", "REJECTED", "CANCELLED"], VISIT_SCHEDULED: ["CONTACTED", "INSPECTED", "INSPECTION_FAILED", "CANCELLED"], INSPECTED: ["READY_TO_PUBLISH", "REJECTED", "CANCELLED"], READY_TO_PUBLISH: ["PUBLISHED", "REJECTED", "CANCELLED"], PUBLISHED: ["AUCTION_COMPLETED", "CANCELLED"], AUCTION_COMPLETED: ["SOLD", "UNSOLD"], SOLD: [], UNSOLD: [], CANCELLED: [], REJECTED: [], INSPECTION_FAILED: ["VISIT_SCHEDULED", "CANCELLED"] };
      if (!allowed[before.rows[0].status]?.includes(input.data.status)) return { invalid: true as const };
      const active = !["SOLD", "UNSOLD", "CANCELLED", "REJECTED"].includes(input.data.status);
      const updated = await client.query("UPDATE leads SET status=$2,active=$3,updated_at=now() WHERE id=$1 RETURNING id,status,active,updated_at", [id.data, input.data.status, active]);
      await client.query("INSERT INTO admin_audit(actor_id,action,entity_type,entity_id,reason,before_redacted,after_redacted) VALUES ($1,'LEAD_STATUS_CHANGED','LEAD',$2,$3,$4::jsonb,$5::jsonb)", [req.principal!.id, id.data, input.data.reason ?? null, JSON.stringify(before.rows[0]), JSON.stringify(updated.rows[0])]);
      return { lead: updated.rows[0] };
    });
    if (!result) return fail(res, 404, "LEAD_NOT_FOUND", "Lead not found");
    if ("invalid" in result) return fail(res, 409, "INVALID_STATUS_TRANSITION", "Lead cannot move to the requested status");
    res.json({ data: result });
  } catch (error) { return next(error); }
});

adminRouter.post("/leads/:leadId/appointments", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const id = z.string().uuid().safeParse(req.params.leadId); const input = appointmentSchema.safeParse(req.body);
    if (!id.success || !input.success || new Date(input.data?.scheduledAt ?? 0) <= new Date()) return fail(res, 422, "VALIDATION_ERROR", "A valid future appointment time is required");
    const appointment = await withTransaction(async (client) => {
      const lead = await client.query("SELECT status FROM leads WHERE id=$1 FOR UPDATE", [id.data]);
      if (!lead.rows[0]) return undefined;
      if (!["NEW", "CONTACTED", "VISIT_SCHEDULED", "INSPECTION_FAILED"].includes(lead.rows[0].status)) return { invalid: true as const };
      const created = await client.query("INSERT INTO appointments(lead_id,scheduled_at,notes,admin_id) VALUES ($1,$2,$3,$4) RETURNING id,lead_id,scheduled_at,status,notes,created_at", [id.data, input.data.scheduledAt, input.data.notes ?? null, req.principal!.id]);
      await client.query("UPDATE leads SET status='VISIT_SCHEDULED',updated_at=now() WHERE id=$1", [id.data]);
      await client.query("INSERT INTO admin_audit(actor_id,action,entity_type,entity_id,after_redacted) VALUES ($1,'APPOINTMENT_SCHEDULED','LEAD',$2,$3::jsonb)", [req.principal!.id, id.data, JSON.stringify(created.rows[0])]);
      return { appointment: created.rows[0] };
    });
    if (!appointment) return fail(res, 404, "LEAD_NOT_FOUND", "Lead not found");
    if ("invalid" in appointment) return fail(res, 409, "INVALID_STATUS_TRANSITION", "Appointment cannot be scheduled at this lead status");
    res.status(201).json({ data: appointment });
  } catch (error) { return next(error); }
});

adminRouter.patch("/appointments/:appointmentId", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!adminOnly(req, res)) return;
    const id = z.string().uuid().safeParse(req.params.appointmentId); const input = appointmentUpdateSchema.safeParse(req.body);
    if (!id.success || !input.success) return fail(res, 422, "VALIDATION_ERROR", "Appointment ID and a valid update are required");
    if (input.data.scheduledAt && new Date(input.data.scheduledAt) <= new Date()) return fail(res, 422, "VALIDATION_ERROR", "Appointment time must be in the future");
    const updated = await withTransaction(async (client) => {
      const before = await client.query("SELECT id,lead_id,scheduled_at,status,notes FROM appointments WHERE id=$1 FOR UPDATE", [id.data]);
      if (!before.rows[0]) return undefined;
      const result = await client.query("UPDATE appointments SET scheduled_at=COALESCE($2,scheduled_at),status=COALESCE($3,status),notes=COALESCE($4,notes),updated_at=now() WHERE id=$1 RETURNING id,lead_id,scheduled_at,status,notes,updated_at", [id.data, input.data.scheduledAt ?? null, input.data.status ?? null, input.data.notes ?? null]);
      await client.query("INSERT INTO admin_audit(actor_id,action,entity_type,entity_id,before_redacted,after_redacted) VALUES ($1,'APPOINTMENT_UPDATED','APPOINTMENT',$2,$3::jsonb,$4::jsonb)", [req.principal!.id, id.data, JSON.stringify(before.rows[0]), JSON.stringify(result.rows[0])]);
      return result.rows[0];
    });
    if (!updated) return fail(res, 404, "APPOINTMENT_NOT_FOUND", "Appointment not found");
    res.json({ data: { appointment: updated } });
  } catch (error) { return next(error); }
});
