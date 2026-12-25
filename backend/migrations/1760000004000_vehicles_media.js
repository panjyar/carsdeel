exports.up = (pgm) => {
  pgm.createTable("media_uploads", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    object_key: { type: "text", notNull: true, unique: true },
    category: { type: "varchar(20)", notNull: true },
    mime_type: { type: "varchar(100)", notNull: true },
    size_bytes: { type: "bigint", notNull: true },
    status: { type: "varchar(16)", notNull: true, default: "PENDING" },
    expires_at: { type: "timestamptz", notNull: true },
    created_by: { type: "uuid", notNull: true, references: "users(id)", onDelete: "RESTRICT" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("media_uploads", "media_uploads_category_check", { check: "category IN ('FRONT','REAR','LEFT','RIGHT','INTERIOR','ODOMETER')" });
  pgm.addConstraint("media_uploads", "media_uploads_mime_check", { check: "mime_type IN ('image/jpeg','image/png','image/webp')" });
  pgm.addConstraint("media_uploads", "media_uploads_size_check", { check: "size_bytes BETWEEN 1 AND 10485760" });
  pgm.addConstraint("media_uploads", "media_uploads_status_check", { check: "status IN ('PENDING','VALIDATED','ATTACHED','REJECTED')" });
  pgm.createIndex("media_uploads", "expires_at", { name: "media_uploads_expiry_idx" });

  pgm.createTable("vehicles", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    lead_id: { type: "uuid", notNull: true, unique: true, references: "leads(id)", onDelete: "RESTRICT" },
    make: { type: "varchar(80)", notNull: true },
    model: { type: "varchar(100)", notNull: true },
    variant: { type: "varchar(100)", notNull: true },
    model_year: { type: "smallint", notNull: true },
    fuel: { type: "varchar(24)", notNull: true },
    transmission: { type: "varchar(24)", notNull: true },
    colour: { type: "varchar(60)", notNull: true },
    odometer_km: { type: "integer", notNull: true },
    owner_count: { type: "smallint", notNull: true },
    exterior_condition: { type: "text", notNull: true },
    interior_condition: { type: "text", notNull: true },
    tyre_condition: { type: "text", notNull: true },
    condition_notes: { type: "text", notNull: true },
    insurance_status: { type: "varchar(40)", notNull: true },
    loan_status: { type: "varchar(40)", notNull: true },
    inspection_at: { type: "timestamptz", notNull: true },
    location: { type: "text", notNull: true },
    agreed_start_paise: { type: "bigint", notNull: true },
    minimum_increment_paise: { type: "bigint", notNull: true },
    consent_at: { type: "timestamptz", notNull: true },
    consent_by: { type: "uuid", notNull: true, references: "users(id)", onDelete: "RESTRICT" },
    created_by: { type: "uuid", notNull: true, references: "users(id)", onDelete: "RESTRICT" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("vehicles", "vehicles_year_check", { check: "model_year BETWEEN 1900 AND 2100" });
  pgm.addConstraint("vehicles", "vehicles_odometer_check", { check: "odometer_km > 0" });
  pgm.addConstraint("vehicles", "vehicles_owner_count_check", { check: "owner_count > 0" });
  pgm.addConstraint("vehicles", "vehicles_price_check", { check: "agreed_start_paise > 0 AND minimum_increment_paise > 0" });
  pgm.createIndex("vehicles", "created_by", { name: "vehicles_created_by_idx" });

  pgm.createTable("vehicle_photos", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    vehicle_id: { type: "uuid", notNull: true, references: "vehicles(id)", onDelete: "RESTRICT" },
    upload_id: { type: "uuid", notNull: true, unique: true, references: "media_uploads(id)", onDelete: "RESTRICT" },
    category: { type: "varchar(20)", notNull: true },
    object_key: { type: "text", notNull: true, unique: true },
    mime_type: { type: "varchar(100)", notNull: true },
    size_bytes: { type: "bigint", notNull: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("vehicle_photos", "vehicle_photos_category_check", { check: "category IN ('FRONT','REAR','LEFT','RIGHT','INTERIOR','ODOMETER')" });
  pgm.addConstraint("vehicle_photos", "vehicle_photos_vehicle_category_uq", { unique: ["vehicle_id", "category"] });
  pgm.createIndex("vehicle_photos", "vehicle_id", { name: "vehicle_photos_vehicle_idx" });
};

exports.down = (pgm) => {
  pgm.dropTable("vehicle_photos");
  pgm.dropTable("vehicles");
  pgm.dropTable("media_uploads");
};
