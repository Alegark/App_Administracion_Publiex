-- Directorio interno de autorizacion. Access sigue siendo la autoridad de
-- identidad y sesion. Turso solo conserva la relacion sub -> permisos.
CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY NOT NULL,
  access_sub TEXT NOT NULL UNIQUE CHECK (length(trim(access_sub)) > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  email_snapshot TEXT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by_subject TEXT NOT NULL,
  updated_by_subject TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY NOT NULL CHECK (length(trim(code)) > 0),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  is_system INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY NOT NULL CHECK (length(trim(code)) > 0),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL,
  role_code TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
  assigned_by_subject TEXT NOT NULL,
  PRIMARY KEY (user_id, role_code),
  FOREIGN KEY (user_id) REFERENCES admin_users (id) ON DELETE CASCADE,
  FOREIGN KEY (role_code) REFERENCES roles (code) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_code TEXT NOT NULL,
  permission_code TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
  assigned_by_subject TEXT NOT NULL,
  PRIMARY KEY (role_code, permission_code),
  FOREIGN KEY (role_code) REFERENCES roles (code) ON DELETE CASCADE,
  FOREIGN KEY (permission_code) REFERENCES permissions (code) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_users_status
  ON admin_users (status, updated_at);
CREATE INDEX IF NOT EXISTS idx_user_roles_role
  ON user_roles (role_code, user_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission
  ON role_permissions (permission_code, role_code);

INSERT OR IGNORE INTO roles
  (code, display_name, is_system, created_at, updated_at)
VALUES
  ('owner_admin', 'Administrador propietario', 1, '2026-09-08T00:00:00.000Z', '2026-09-08T00:00:00.000Z');

INSERT OR IGNORE INTO permissions
  (code, description, created_at, updated_at)
VALUES
  ('admin.access', 'Acceso al administrativo Publiex', '2026-09-08T00:00:00.000Z', '2026-09-08T00:00:00.000Z');

INSERT OR IGNORE INTO role_permissions
  (role_code, permission_code, assigned_at, assigned_by_subject)
VALUES
  ('owner_admin', 'admin.access', '2026-09-08T00:00:00.000Z', 'system:migration');
