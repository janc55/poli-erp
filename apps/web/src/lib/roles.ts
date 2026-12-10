export const FINANCIAL_ROLES = ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING'];
export const APPOINTMENT_WRITE_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'RECEPTION',
  'NURSE',
];
export const PATIENT_WRITE_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'RECEPTION',
  'NURSE',
];
export const BILLING_VIEW_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'RECEPTION',
  'ACCOUNTING',
];

export function hasAnyRole(
  role: string | null | undefined,
  roles: string[],
): boolean {
  return Boolean(role && roles.includes(role));
}
