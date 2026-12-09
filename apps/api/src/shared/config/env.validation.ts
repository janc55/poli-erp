type EnvConfig = Record<string, unknown>;

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function required(config: EnvConfig, key: string): string {
  const value = asString(config[key]);
  if (!value) {
    throw new Error(`[config] Falta la variable de entorno obligatoria: ${key}`);
  }
  return value;
}

/**
 * Validación mínima de entorno ejecutada por ConfigModule al arrancar.
 * Falla rápido en producción si faltan secretos o hay valores inválidos.
 */
export function validateEnv(config: EnvConfig): EnvConfig {
  required(config, 'DATABASE_URL');
  const jwtSecret = required(config, 'JWT_SECRET');
  const nodeEnv = asString(config.NODE_ENV) ?? 'development';

  if (nodeEnv === 'production' && jwtSecret.length < 32) {
    throw new Error(
      '[config] JWT_SECRET debe tener al menos 32 caracteres en producción',
    );
  }

  const rawPort = asString(config.API_PORT) ?? '3001';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`[config] API_PORT inválido: ${rawPort}`);
  }

  const storageDriver = asString(config.STORAGE_DRIVER) ?? 'local';
  if (!['local', 's3'].includes(storageDriver)) {
    throw new Error(
      `[config] STORAGE_DRIVER inválido: ${storageDriver} (use local o s3)`,
    );
  }
  const rawMaxMb = asString(config.UPLOAD_MAX_MB) ?? '10';
  const uploadMaxMb = Number(rawMaxMb);
  if (!Number.isFinite(uploadMaxMb) || uploadMaxMb <= 0) {
    throw new Error(`[config] UPLOAD_MAX_MB inválido: ${rawMaxMb}`);
  }

  return {
    ...config,
    NODE_ENV: nodeEnv,
    API_PORT: port,
    STORAGE_DRIVER: storageDriver,
    UPLOAD_MAX_MB: uploadMaxMb,
  };
}
