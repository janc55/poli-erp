import { validateEnv } from './env.validation';

const baseConfig = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'a'.repeat(40),
  NODE_ENV: 'development',
  API_PORT: '3001',
};

describe('validateEnv', () => {
  it('normaliza API_PORT a número', () => {
    const result = validateEnv({ ...baseConfig });
    expect(result.API_PORT).toBe(3001);
  });

  it('falla si falta DATABASE_URL', () => {
    const { DATABASE_URL: _ignored, ...withoutDb } = baseConfig;
    expect(() => validateEnv(withoutDb)).toThrow('DATABASE_URL');
  });

  it('falla si falta JWT_SECRET', () => {
    const { JWT_SECRET: _ignored, ...withoutSecret } = baseConfig;
    expect(() => validateEnv(withoutSecret)).toThrow('JWT_SECRET');
  });

  it('exige un secreto largo en producción', () => {
    expect(() =>
      validateEnv({ ...baseConfig, NODE_ENV: 'production', JWT_SECRET: 'short' }),
    ).toThrow('32 caracteres');
  });

  it('rechaza puertos inválidos', () => {
    expect(() => validateEnv({ ...baseConfig, API_PORT: '70000' })).toThrow(
      'API_PORT',
    );
  });
});
