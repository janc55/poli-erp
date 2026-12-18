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
export const LAB_VIEW_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'DOCTOR',
  'RECEPTION',
  'ACCOUNTING',
  'LAB',
];
export const LAB_REQUEST_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'DOCTOR',
  'RECEPTION',
  'LAB',
];
export const LAB_PROCESS_ROLES = ['SUPER_ADMIN', 'ADMIN', 'LAB'];
export const LAB_RESULT_VIEW_ROLES = ['SUPER_ADMIN', 'ADMIN', 'DOCTOR', 'LAB'];
export const LAB_DELIVER_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'LAB',
  'RECEPTION',
];
export const LAB_MANAGE_ROLES = ['SUPER_ADMIN', 'ADMIN'];
export const LAB_CANCEL_ROLES = ['SUPER_ADMIN', 'ADMIN', 'LAB'];

export function hasAnyRole(
  role: string | null | undefined,
  roles: string[],
): boolean {
  return Boolean(role && roles.includes(role));
}
