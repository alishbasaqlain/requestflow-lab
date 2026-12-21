-- One bounded month per demo workspace. Its version guards all optimistic writes.
CREATE TABLE IF NOT EXISTS workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 revision integer NOT NULL DEFAULT 0,
 data jsonb NOT NULL CHECK (jsonb_typeof(data)='object'),
 expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
CREATE INDEX IF NOT EXISTS workspace_expiry ON workspaces(expires_at);
CREATE TABLE IF NOT EXISTS passes (
 digest text PRIMARY KEY,
 workspace uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('staff','invite','client')),
 client text,
 expires_at timestamptz NOT NULL,
 CHECK((kind='staff')=(client IS NULL))
);
CREATE INDEX IF NOT EXISTS passes_by_workspace ON passes(workspace);
CREATE INDEX IF NOT EXISTS pass_expiry ON passes(expires_at);
