-- La exportación de pacientes está restringida por rol (SUPER_ADMIN).
-- Se elimina el permiso granular que ya no se usa para evitar que la matriz
-- de roles muestre un permiso que no habilita el endpoint.

DELETE FROM "role_permissions"
WHERE "permissionId" IN (
  SELECT "id" FROM "permissions" WHERE "code" = 'patients:export'
);

DELETE FROM "permissions" WHERE "code" = 'patients:export';
