import {
  Activity,
  Baby,
  Bone,
  Brain,
  FlaskConical,
  HeartPulse,
  Scan,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react';
import type { ServiceContent } from '@/content/services';

const ICONS: Record<ServiceContent['icon'], LucideIcon> = {
  pediatrics: Baby,
  gynecology: HeartPulse,
  internal: Stethoscope,
  preventive: ShieldCheck,
  cardiology: Activity,
  dermatology: Sparkles,
  trauma: Bone,
  lab: FlaskConical,
  ultrasound: Scan,
  tomography: Brain,
  xray: Scan,
};

export function ServiceIcon({
  icon,
  className = 'h-6 w-6',
}: {
  icon: ServiceContent['icon'];
  className?: string;
}) {
  const Icon = ICONS[icon] ?? Stethoscope;
  return <Icon className={className} aria-hidden="true" />;
}
