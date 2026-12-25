import { Router, type Response } from "express";
import { z } from "zod";
import { pool } from "../../db/pool";
import { withTransaction } from "../../db/transaction";
import { authenticate, csrfProtection } from "../auth/auth.routes";
import { localObjectKey, localStorageEnabled, readLocalImage, sanitizedImage, saveLocalImage } from "./local-media";

const categories = ["FRONT", "REAR", "LEFT", "RIGHT", "INTERIOR", "ODOMETER"] as const;
const uploadRequest = z.object({ category: z.enum(categories), mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), sizeBytes: z.number().int().positive().max(10 * 1024 * 1024) });
const vehicleRequest = z.object({ make: z.string().trim().min(1).max(80), model: z.string().trim().min(1).max(100), variant: z.string().trim().min(1).max(100), year: z.number().int().min(1900).max(2100), fuel: z.string().trim().min(1).max(24), transmission: z.string().trim().min(1).max(24), colour: z.string().trim().min(1).max(60), odometerKm: z.number().int().positive(), ownerCount: z.number().int().positive().max(20), exteriorCondition: z.string().trim().min(1), interiorCondition: z.string().trim().min(1), tyreCondition: z.string().trim().min(1), conditionNotes: z.string().trim().min(1), insuranceStatus: z.string().trim().min(1).max(40), loanStatus: z.string().trim().min(1).max(40), inspectionAt: z.string().datetime(), location: z.string().trim().min(1), agreedStartPaise: z.string().regex(/^[1-9]\d*$/), minimumIncrementPaise: z.string().regex(/^[1-9]\d*$/), consentRecorded: z.literal(true), photoIds: z.array(z.string().uuid()).length(6) });
function fail(res: Response, status: number, code: string, message: string) { return res.status(status).json({ error: { code, message } }); }
function isAdmin(req: Express.Request, res: Response): boolean { if (!req.principal) { fail(res, 401, "UNAUTHENTICATED", "Authentication required"); return false; } if (req.principal.role !== "ADMIN") { fail(res, 403, "FORBIDDEN", "Admin role required"); return false; } return true; }

export const vehiclesRouter = Router();

vehiclesRouter.post("/media/uploads", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!isAdmin(req, res)) return;
    if (!localStorageEnabled()) return fail(res, 503, "LOCAL_STORAGE_DISABLED", "Local media storage is development-only");
    const parsed = uploadRequest.safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "VALIDATION_ERROR", "Category, supported image MIME type, and size up to 10 MiB are required");
    const key = localObjectKey();
    const result = await pool.query("INSERT INTO media_uploads(object_key,category,mime_type,size_bytes,status,expires_at,created_by) VALUES ($1,$2,$3,$4,'PENDING',now()+interval '15 minutes',$5) RETURNING id,category,mime_type,size_bytes,expires_at", [key, parsed.data.category, parsed.data.mimeType, parsed.data.sizeBytes, req.principal!.id]);
    res.status(201).json({ data: { upload: result.rows[0], uploadUrl: `/api/v1/admin/media/uploads/${result.rows[0].id}/content`, method: "PUT", expiresAt: result.rows[0].expires_at } });
  } catch (error) { return next(error); }
});

vehiclesRouter.put("/media/uploads/:uploadId/content", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!isAdmin(req, res)) return;
    if (!localStorageEnabled()) return fail(res, 503, "LOCAL_STORAGE_DISABLED", "Local media storage is development-only");
    const id = z.string().uuid().safeParse(req.params.uploadId);
    if (!id.success || !Buffer.isBuffer(req.body)) return fail(res, 422, "VALIDATION_ERROR", "A valid upload ID and raw image bytes are required");
    const found = await pool.query("SELECT object_key,mime_type,size_bytes,expires_at,status FROM media_uploads WHERE id=$1", [id.data]);
    const upload = found.rows[0];
    if (!upload || upload.expires_at <= new Date() || upload.status !== "PENDING") return fail(res, 404, "UPLOAD_NOT_FOUND", "Upload is missing, expired, or already processed");
    if (req.body.length !== Number(upload.size_bytes) || req.body.length > 10 * 1024 * 1024) return fail(res, 422, "UPLOAD_SIZE_MISMATCH", "Uploaded bytes do not match the declared size");
    const image = sanitizedImage(req.body, upload.mime_type);
    if (!image) return fail(res, 422, "INVALID_IMAGE", "Uploaded bytes are not a supported image of the declared type");
    await saveLocalImage(upload.object_key, image.bytes);
    const updated = await pool.query("UPDATE media_uploads SET status='VALIDATED',size_bytes=$2 WHERE id=$1 RETURNING id,category,mime_type,size_bytes,status", [id.data, image.bytes.length]);
    res.json({ data: { upload: updated.rows[0] } });
  } catch (error) { return next(error); }
});

vehiclesRouter.get("/media/uploads/:uploadId/content", authenticate, async (req, res, next) => {
  try {
    if (!isAdmin(req, res)) return;
    const id = z.string().uuid().safeParse(req.params.uploadId);
    if (!id.success) return fail(res, 422, "VALIDATION_ERROR", "A valid upload ID is required");
    const found = await pool.query("SELECT object_key,mime_type,status FROM media_uploads WHERE id=$1", [id.data]);
    if (!found.rows[0] || found.rows[0].status === "PENDING") return fail(res, 404, "MEDIA_NOT_FOUND", "Validated image not found");
    const bytes = await readLocalImage(found.rows[0].object_key);
    res.type(found.rows[0].mime_type).send(bytes);
  } catch (error) { return next(error); }
});

vehiclesRouter.post("/leads/:leadId/vehicle", authenticate, csrfProtection, async (req, res, next) => {
  try {
    if (!isAdmin(req, res)) return;
    const leadId = z.string().uuid().safeParse(req.params.leadId); const input = vehicleRequest.safeParse(req.body);
    if (!leadId.success || !input.success) return fail(res, 422, "VALIDATION_ERROR", "Complete vehicle details, six photo IDs, and recorded seller consent are required");
    const data = input.data;
    const result = await withTransaction(async (client) => {
      const lead = await client.query("SELECT status FROM leads WHERE id=$1 FOR UPDATE", [leadId.data]);
      if (!lead.rows[0]) return { missing: true as const };
      if (!["INSPECTED", "READY_TO_PUBLISH"].includes(lead.rows[0].status)) return { invalid: true as const };
      const uploads = await client.query("SELECT id,category,object_key,mime_type,size_bytes FROM media_uploads WHERE id=ANY($1::uuid[]) AND status='VALIDATED' AND expires_at>now() FOR UPDATE", [data.photoIds]);
      if (uploads.rows.length !== 6 || new Set(uploads.rows.map((u: any) => u.category)).size !== 6 || !categories.every((category) => uploads.rows.some((u: any) => u.category === category))) return { photos: true as const };
      const created = await client.query("INSERT INTO vehicles(lead_id,make,model,variant,model_year,fuel,transmission,colour,odometer_km,owner_count,exterior_condition,interior_condition,tyre_condition,condition_notes,insurance_status,loan_status,inspection_at,location,agreed_start_paise,minimum_increment_paise,consent_at,consent_by,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,now(),$21,$21) RETURNING *", [leadId.data,data.make,data.model,data.variant,data.year,data.fuel,data.transmission,data.colour,data.odometerKm,data.ownerCount,data.exteriorCondition,data.interiorCondition,data.tyreCondition,data.conditionNotes,data.insuranceStatus,data.loanStatus,data.inspectionAt,data.location,data.agreedStartPaise,data.minimumIncrementPaise,req.principal!.id]);
      for (const upload of uploads.rows) await client.query("INSERT INTO vehicle_photos(vehicle_id,upload_id,category,object_key,mime_type,size_bytes) VALUES ($1,$2,$3,$4,$5,$6)", [created.rows[0].id, upload.id, upload.category, upload.object_key, upload.mime_type, upload.size_bytes]);
      await client.query("UPDATE media_uploads SET status='ATTACHED' WHERE id=ANY($1::uuid[])", [data.photoIds]);
      await client.query("UPDATE leads SET status='READY_TO_PUBLISH',updated_at=now() WHERE id=$1 AND status='INSPECTED'", [leadId.data]);
      await client.query("INSERT INTO admin_audit(actor_id,action,entity_type,entity_id,after_redacted) VALUES ($1,'VEHICLE_CREATED','VEHICLE',$2,$3::jsonb)", [req.principal!.id, created.rows[0].id, JSON.stringify({ leadId: leadId.data, photoCount: uploads.rows.length, consentRecorded: true })]);
      return { vehicle: created.rows[0], photoCount: uploads.rows.length };
    });
    if ("missing" in result) return fail(res, 404, "LEAD_NOT_FOUND", "Lead not found");
    if ("invalid" in result) return fail(res, 409, "LEAD_NOT_INSPECTED", "Vehicle listing requires an inspected lead");
    if ("photos" in result) return fail(res, 422, "PHOTO_CATEGORIES_INCOMPLETE", "One validated image per required category is required");
    res.status(201).json({ data: result });
  } catch (error) { return next(error); }
});
