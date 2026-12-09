import { decodeJwt } from 'jose';

/**
 * Validación mínima de sesión en Edge: decodifica el JWT y verifica `exp`.
 * La firma se valida en la API, que es la fuente de verdad.
 */
export function isTokenValid(token: string): boolean {
  try {
    const payload = decodeJwt(token);
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}
