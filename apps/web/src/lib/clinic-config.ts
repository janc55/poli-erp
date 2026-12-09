import { formatCurrency } from './format';

export interface ClinicConfig {
  currency: string;
  currencySymbol: string;
  locale: string;
  timezone: string;
}

export const DEFAULT_CLINIC_CONFIG: ClinicConfig = {
  currency: 'BOB',
  currencySymbol: 'Bs.',
  locale: 'es-BO',
  timezone: 'America/La_Paz',
};

export function formatClinicCurrency(
  amount: number | string | null | undefined,
  config: Pick<ClinicConfig, 'currency' | 'locale'> = DEFAULT_CLINIC_CONFIG,
) {
  return formatCurrency(amount, config);
}
