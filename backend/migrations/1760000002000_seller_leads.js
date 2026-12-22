exports.up = (pgm) => {
  pgm.createTable("leads", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    seller_id: { type: "uuid", notNull: true, references: "users(id)", onDelete: "RESTRICT" },
    registration_number: { type: "varchar(32)", notNull: true },
    registration_normalized: { type: "varchar(32)", notNull: true },
    address: { type: "text" },
    latitude: { type: "numeric(9,6)" },
    longitude: { type: "numeric(9,6)" },
    status: { type: "varchar(32)", notNull: true, default: "NEW" },
    active: { type: "boolean", notNull: true, default: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("leads", "leads_status_check", { check: "status IN ('NEW','CONTACTED','VISIT_SCHEDULED','INSPECTED','READY_TO_PUBLISH','PUBLISHED','AUCTION_COMPLETED','SOLD','UNSOLD','CANCELLED','REJECTED','INSPECTION_FAILED')" });
  pgm.addConstraint("leads", "leads_location_check", { check: "(latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)" });
  pgm.addConstraint("leads", "leads_location_source_check", { check: "(address IS NOT NULL AND length(trim(address)) > 0) OR (latitude IS NOT NULL AND longitude IS NOT NULL)" });
  pgm.addConstraint("leads", "leads_registration_normalized_check", { check: "registration_normalized = upper(regexp_replace(registration_number, '[^A-Za-z0-9]', '', 'g')) AND length(registration_normalized) BETWEEN 5 AND 32" });
  pgm.createIndex("leads", "registration_normalized", { name: "leads_active_reg_uq", unique: true, where: "active" });
  pgm.createIndex("leads", ["seller_id", "created_at"], { name: "leads_seller_created_idx" });
};

exports.down = (pgm) => pgm.dropTable("leads");
