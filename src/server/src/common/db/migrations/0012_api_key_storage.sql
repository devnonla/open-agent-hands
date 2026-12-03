ALTER TABLE api_keys ADD COLUMN storage_unrestricted INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS api_key_storage_spaces (
  api_key_id TEXT NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
  space_id   TEXT NOT NULL REFERENCES storage_spaces(id) ON DELETE CASCADE,
  PRIMARY KEY (api_key_id, space_id)
);

CREATE INDEX IF NOT EXISTS idx_api_key_storage_spaces_space ON api_key_storage_spaces(space_id);
