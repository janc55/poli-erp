import { redirect } from 'next/navigation';

export default function AdminLoginRedirectPage() {
  const erpUrl = (process.env.NEXT_PUBLIC_ERP_URL ?? 'https://erp.nettidev.com').replace(
    /\/$/,
    '',
  );
  redirect(`${erpUrl}/login`);
}
