CREATE TABLE app_user (
    id UUID PRIMARY KEY,
    login VARCHAR(32) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    role VARCHAR(16) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX app_user_login_unique ON app_user (lower(login));
CREATE UNIQUE INDEX app_user_email_unique ON app_user (lower(email));
CREATE UNIQUE INDEX app_user_phone_unique ON app_user (phone);

CREATE TABLE user_profile (
    user_id UUID PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
    avatar_path VARCHAR(512)
);

CREATE TABLE user_limits (
    user_id UUID PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
    daily_exports INTEGER CHECK (daily_exports IS NULL OR daily_exports >= 0),
    max_file_bytes BIGINT CHECK (max_file_bytes IS NULL OR max_file_bytes > 0)
);

CREATE TABLE refresh_token (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE email_verification (
    email VARCHAR(254) PRIMARY KEY,
    code_hash CHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE daily_usage (
    bucket_key VARCHAR(80) NOT NULL,
    usage_date DATE NOT NULL,
    exports INTEGER NOT NULL DEFAULT 0 CHECK (exports >= 0),
    PRIMARY KEY (bucket_key, usage_date)
);

CREATE TABLE conversion (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES app_user(id) ON DELETE SET NULL,
    guest_key VARCHAR(80),
    output_format VARCHAR(8) NOT NULL CHECK (output_format IN ('MP3', 'WAV', 'FLAC', 'AAC', 'OGG', 'M4A')),
    bitrate INTEGER NOT NULL CHECK (bitrate BETWEEN 96 AND 320),
    input_bytes BIGINT NOT NULL CHECK (input_bytes > 0),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED')),
    failure_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    CHECK (user_id IS NULL OR guest_key IS NULL)
);
CREATE INDEX conversion_created_at_idx ON conversion (created_at);
CREATE INDEX conversion_user_created_idx ON conversion (user_id, created_at);
CREATE INDEX conversion_guest_created_idx ON conversion (guest_key, created_at);
