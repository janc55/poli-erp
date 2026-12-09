import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearStoredSession,
  getStoredRefreshToken,
  getStoredToken,
  getStoredUser,
  persistSession,
} from './session';

const user = {
  id: 'user-1',
  email: 'admin@unior.local',
  role: 'ADMIN',
  clinicId: 'clinic-1',
  firstName: 'Admin',
  lastName: 'Test',
};

describe('auth session storage', () => {
  beforeEach(() => {
    localStorage.clear();
    clearStoredSession();
  });

  it('persiste tokens y usuario', () => {
    persistSession('access-token', 'refresh-token', user);

    expect(getStoredToken()).toBe('access-token');
    expect(getStoredRefreshToken()).toBe('refresh-token');
    expect(getStoredUser()).toEqual(user);
  });

  it('limpia la sesión local', () => {
    persistSession('access-token', 'refresh-token', user);
    clearStoredSession();

    expect(getStoredToken()).toBeNull();
    expect(getStoredRefreshToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
  });
});
