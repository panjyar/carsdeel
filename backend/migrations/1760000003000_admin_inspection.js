exports.up = (pgm) => {
  pgm.createTable("appointments", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    lead_id: { type: "uuid", notNull: true, references: "leads(id)", onDelete: "RESTRICT" },
    scheduled_at: { type: "timestamptz", notNull: true },
    status: { type: "varchar(24)", notNull: true, default: "SCHEDULED" },
    notes: { type: "text" },
    admin_id: { type: "uuid", notNull: true, references: "users(id)", onDelete: "RESTRICT" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("appointments", "appointments_status_check", { check: "status IN ('SCHEDULED','COMPLETED','CANCELLED')" });
  pgm.createIndex("appointments", ["lead_id", "created_at"], { name: "appointments_lead_created_idx" });
  pgm.createIndex("appointments", "scheduled_at", { name: "appointments_scheduled_idx" });

  pgm.createTable("admin_audit", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    actor_id: { type: "uuid", notNull: true, references: "users(id)", onDelete: "RESTRICT" },
    action: { type: "varchar(80)", notNull: true },
    entity_type: { type: "varchar(40)", notNull: true },
    entity_id: { type: "uuid", notNull: true },
    reason: { type: "text" },
    before_redacted: { type: "jsonb" },
    after_redacted: { type: "jsonb" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("admin_audit", ["entity_type", "entity_id", "created_at"], { name: "admin_audit_entity_created_idx" });
};

exports.down = (pgm) => {
  pgm.dropTable("admin_audit");
  pgm.dropTable("appointments");
};
