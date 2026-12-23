-- Cambio obligatorio de contraseña al primer inicio de sesión.

ALTER TABLE "users"
  ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
