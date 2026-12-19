exports.up = (pgm) => {
  pgm.addColumn("sessions", {
    absolute_expires_at: { type: "timestamptz", notNull: true, default: pgm.func("now() + interval '7 days'") },
  });
  pgm.sql("UPDATE sessions SET absolute_expires_at = expires_at WHERE absolute_expires_at < expires_at");
  pgm.addConstraint("sessions", "sessions_absolute_expiry_check", {
    check: "absolute_expires_at >= expires_at AND absolute_expires_at > created_at",
  });
};

exports.down = (pgm) => {
  pgm.dropConstraint("sessions", "sessions_absolute_expiry_check");
  pgm.dropColumn("sessions", "absolute_expires_at");
};
