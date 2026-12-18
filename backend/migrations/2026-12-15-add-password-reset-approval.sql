ALTER TABLE users
  ADD COLUMN password_reset_requires_approval BOOLEAN NOT NULL DEFAULT FALSE;
