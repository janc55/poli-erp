-- Permisos del módulo de imagenología
INSERT INTO "permissions" ("id", "code", "module", "action", "createdAt") VALUES
  (gen_random_uuid(), 'imaging:read', 'imaging', 'READ', NOW()),
  (gen_random_uuid(), 'imaging:request', 'imaging', 'WRITE', NOW()),
  (gen_random_uuid(), 'imaging:perform', 'imaging', 'WRITE', NOW()),
  (gen_random_uuid(), 'imaging:report', 'imaging', 'WRITE', NOW()),
  (gen_random_uuid(), 'imaging:validate', 'imaging', 'WRITE', NOW()),
  (gen_random_uuid(), 'imaging:manage', 'imaging', 'WRITE', NOW()),
  (gen_random_uuid(), 'imaging:cancel', 'imaging', 'DELETE', NOW()),
  (gen_random_uuid(), 'imaging:deliver', 'imaging', 'WRITE', NOW())
ON CONFLICT ("code") DO NOTHING;

-- Asignación de permisos por rol
INSERT INTO "role_permissions" ("id", "role", "permissionId")
SELECT gen_random_uuid(), v.role::"Role", p."id"
FROM (
  VALUES
    ('SUPER_ADMIN', 'imaging:read'),
    ('SUPER_ADMIN', 'imaging:request'),
    ('SUPER_ADMIN', 'imaging:perform'),
    ('SUPER_ADMIN', 'imaging:report'),
    ('SUPER_ADMIN', 'imaging:validate'),
    ('SUPER_ADMIN', 'imaging:manage'),
    ('SUPER_ADMIN', 'imaging:cancel'),
    ('SUPER_ADMIN', 'imaging:deliver'),
    ('ADMIN', 'imaging:read'),
    ('ADMIN', 'imaging:request'),
    ('ADMIN', 'imaging:perform'),
    ('ADMIN', 'imaging:report'),
    ('ADMIN', 'imaging:validate'),
    ('ADMIN', 'imaging:manage'),
    ('ADMIN', 'imaging:cancel'),
    ('ADMIN', 'imaging:deliver'),
    ('DOCTOR', 'imaging:read'),
    ('DOCTOR', 'imaging:request'),
    ('NURSE', 'imaging:read'),
    ('RECEPTION', 'imaging:read'),
    ('RECEPTION', 'imaging:request'),
    ('RECEPTION', 'imaging:deliver'),
    ('ACCOUNTING', 'imaging:read'),
    ('IMAGING', 'imaging:read'),
    ('IMAGING', 'imaging:perform'),
    ('IMAGING', 'imaging:report'),
    ('IMAGING', 'imaging:validate'),
    ('IMAGING', 'imaging:cancel'),
    ('IMAGING', 'imaging:deliver'),
    ('IMAGING', 'medical-records:read'),
    ('IMAGING', 'patients:read'),
    ('IMAGING', 'documents:read'),
    ('IMAGING', 'reports:read'),
    ('IMAGING', 'service-orders:read'),
    ('IMAGING', 'receipts:read')
) AS v(role, permission_code)
JOIN "permissions" p ON p."code" = v.permission_code
ON CONFLICT ("role", "permissionId") DO NOTHING;
