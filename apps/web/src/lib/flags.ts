export function resolveFiscalInvoicingFlag(value?: string): boolean {
  return value === 'true' || value === '1';
}

/**
 * Facturación fiscal SIN latente. Por defecto deshabilitada: la UI trabaja
 * con órdenes de servicio y comprobantes internos no fiscales.
 */
export const FISCAL_INVOICING_ENABLED = resolveFiscalInvoicingFlag(
  process.env.NEXT_PUBLIC_ENABLE_FISCAL_INVOICING,
);
