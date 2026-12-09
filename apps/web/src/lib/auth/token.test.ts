// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import { isTokenValid } from './token';

const secret = new TextEncoder().encode('test-secret');

async function tokenWithExpiration(expiration: string) {
  return new SignJWT({ role: 'ADMIN' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(secret);
}

describe('isTokenValid', () => {
  it('acepta un token vigente', async () => {
    const token = await tokenWithExpiration('1h');
    expect(isTokenValid(token)).toBe(true);
  });

  it('rechaza un token expirado', async () => {
    const token = await tokenWithExpiration('0s');
    expect(isTokenValid(token)).toBe(false);
  });

  it('rechaza un token malformado', () => {
    expect(isTokenValid('not-a-jwt')).toBe(false);
  });
});
