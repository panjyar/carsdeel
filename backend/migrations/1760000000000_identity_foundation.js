
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      role VARCHAR(10) NOT NULL
        CHECK (role IN ('SELLER', 'DEALER', 'ADMIN')),

      phone_e164 VARCHAR(16) UNIQUE,

      email VARCHAR(254),

      name VARCHAR(150),

      password_hash TEXT,

      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      CONSTRAINT users_phone_format_check
        CHECK (
          phone_e164 IS NULL OR
          phone_e164 ~ '^[+][1-9][0-9]{1,14}$'
        ),

      CONSTRAINT users_role_credentials_check
        CHECK (
          (
            role = 'ADMIN'
            AND email IS NOT NULL
            AND length(trim(email)) > 0
            AND password_hash IS NOT NULL
          )
          OR
          (
            role IN ('SELLER', 'DEALER')
            AND phone_e164 IS NOT NULL
            AND password_hash IS NULL
          )
        )
    );

    CREATE UNIQUE INDEX users_admin_email_uq
      ON users (lower(trim(email)))
      WHERE role = 'ADMIN';


    CREATE TABLE dealer_profiles (
      user_id UUID PRIMARY KEY
        REFERENCES users(id) ON DELETE RESTRICT,

      dealership_name VARCHAR(200) NOT NULL,

      business_address TEXT NOT NULL,

      verification_status VARCHAR(20)
        NOT NULL DEFAULT 'PENDING'
        CHECK (
          verification_status IN (
            'PENDING',
            'APPROVED',
            'REJECTED'
          )
        ),

      blocked_at TIMESTAMPTZ,

      blocked_reason TEXT,

      membership_expires_at TIMESTAMPTZ,

      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      CONSTRAINT dealer_block_reason_check
        CHECK (
          (blocked_at IS NULL AND blocked_reason IS NULL)
          OR
          (
            blocked_at IS NOT NULL
            AND blocked_reason IS NOT NULL
            AND length(trim(blocked_reason)) > 0
          )
        )
    );

    CREATE INDEX dealer_profiles_verification_idx
      ON dealer_profiles (verification_status);


    CREATE TABLE sessions (
      id_hash CHAR(64) PRIMARY KEY
        CHECK (id_hash ~ '^[0-9a-f]{64}$'),

      user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,

      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      expires_at TIMESTAMPTZ NOT NULL,

      revoked_at TIMESTAMPTZ,

      CONSTRAINT sessions_expiry_check
        CHECK (expires_at > created_at)
    );

    CREATE INDEX sessions_user_idx
      ON sessions (user_id);

    CREATE INDEX sessions_expiry_idx
      ON sessions (expires_at);


    CREATE TABLE otp_challenges (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      phone VARCHAR(16) NOT NULL
        CHECK (phone ~ '^[+][1-9][0-9]{1,14}$'),

      role VARCHAR(10) NOT NULL
        CHECK (role IN ('SELLER', 'DEALER')),

      purpose VARCHAR(20) NOT NULL
        CHECK (purpose IN ('LOGIN', 'REGISTER')),

      code_hash TEXT NOT NULL,

      attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts BETWEEN 0 AND 5),

      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      expires_at TIMESTAMPTZ NOT NULL,

      consumed_at TIMESTAMPTZ,

      CONSTRAINT otp_expiry_check
        CHECK (expires_at > created_at)
    );

    CREATE INDEX otp_phone_created_idx
      ON otp_challenges (phone, created_at DESC);

    CREATE INDEX otp_expiry_idx
      ON otp_challenges (expires_at);


    CREATE TABLE verification_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      dealer_id UUID NOT NULL
        REFERENCES dealer_profiles(user_id)
        ON DELETE RESTRICT,

      status VARCHAR(20) NOT NULL
        CHECK (
          status IN ('PENDING', 'APPROVED', 'REJECTED')
        ),

      synthetic BOOLEAN NOT NULL DEFAULT TRUE,

      reviewer_id UUID
        REFERENCES users(id) ON DELETE RESTRICT,

      reviewed_at TIMESTAMPTZ,

      reason TEXT,

      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      CONSTRAINT verification_review_check
        CHECK (
          (
            status = 'PENDING'
            AND reviewer_id IS NULL
            AND reviewed_at IS NULL
          )
          OR
          (
            status IN ('APPROVED', 'REJECTED')
            AND reviewer_id IS NOT NULL
            AND reviewed_at IS NOT NULL
          )
        )
    );

    CREATE INDEX verification_dealer_idx
      ON verification_records (dealer_id, created_at DESC);


    CREATE TABLE terms_acceptances (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

      user_id UUID NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

      version VARCHAR(50) NOT NULL,

      accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),

      CONSTRAINT terms_user_version_uq
        UNIQUE (user_id, version)
    );
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE terms_acceptances;
    DROP TABLE verification_records;
    DROP TABLE otp_challenges;
    DROP TABLE sessions;
    DROP TABLE dealer_profiles;
    DROP TABLE users;
  `);
};
