import { Router, type Response } from "express";
import { z } from "zod";
import { pool } from "../../db/pool";
import { withTransaction } from "../../db/transaction";
import { authenticate, csrfProtection } from "../auth/auth.routes";

const createLeadSchema = z.object({
  registrationNumber: z.string().trim().min(5).max(32).regex(/^[A-Za-z0-9\s-]+$/),
  address: z.string().trim().min(1).max(2000).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
}).superRefine((value, context) => {
  if ((value.latitude === undefined) !== (value.longitude === undefined)) context.addIssue({ code: "custom", message: "Latitude and longitude must be supplied together" });
  if (!value.address && value.latitude === undefined) context.addIssue({ code: "custom", message: "Address or GPS coordinates are required" });
});

function fail(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: { code, message } });
}

export const leadsRouter = Router();

leadsRouter.post("/", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!req.principal) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    if (req.principal.role !== "SELLER") return fail(res, 403, "FORBIDDEN", "Only sellers can submit leads");
    const parsed = createLeadSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "Registration number and an address or GPS coordinates are required");
    const data = parsed.data;
    const normalized = data.registrationNumber.toUpperCase().replace(/[^A-Z0-9]/g, "");
    try {
      const created = await withTransaction(async (client) => {
        const result = await client.query(
          "INSERT INTO leads(seller_id,registration_number,registration_normalized,address,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,registration_number,address,latitude,longitude,status,created_at",
          [req.principal!.id, data.registrationNumber.toUpperCase().replace(/\s+/g, " ").trim(), normalized, data.address ?? null, data.latitude ?? null, data.longitude ?? null]
        );
        return result.rows[0];
      });
      return res.status(201).json({ data: { lead: created } });
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return fail(res, 409, "ACTIVE_REGISTRATION_EXISTS", "An active lead or auction already exists for this registration number");
      throw error;
    }
  } catch (error) { return next(error); }
});

leadsRouter.get("/", authenticate, async (req, res, next) => {
  try {
    if (!req.principal) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    if (req.principal.role !== "SELLER") return fail(res, 403, "FORBIDDEN", "Only sellers can view seller lead submissions");
    const result = await pool.query("SELECT id,registration_number,status,created_at,updated_at FROM leads WHERE seller_id=$1 ORDER BY created_at DESC,id DESC", [req.principal.id]);
    res.json({ data: { leads: result.rows } });
  } catch (error) { return next(error); }
});

leadsRouter.get("/:leadId", authenticate, async (req, res, next) => {
  try {
    if (!req.principal) return fail(res, 401, "UNAUTHENTICATED", "Authentication required");
    if (req.principal.role !== "SELLER") return fail(res, 403, "FORBIDDEN", "Only sellers can view seller lead submissions");
    const parsedId = z.string().uuid().safeParse(req.params.leadId);
    if (!parsedId.success) return fail(res, 422, "VALIDATION_ERROR", "A valid lead ID is required");
    const result = await pool.query("SELECT id,registration_number,address,latitude,longitude,status,created_at,updated_at FROM leads WHERE id=$1 AND seller_id=$2", [parsedId.data, req.principal.id]);
    if (!result.rows[0]) return fail(res, 404, "LEAD_NOT_FOUND", "Lead not found");
    res.json({ data: { lead: result.rows[0] } });
  } catch (error) { return next(error); }
});
