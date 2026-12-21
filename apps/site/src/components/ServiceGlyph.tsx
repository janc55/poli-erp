import type { JSX, SVGProps } from 'react';
import type { ServiceContent } from '@/content/services';
import {
  DoctorGlyph,
  LabGlyph,
  PediatricsGlyph,
  RayXGlyph,
  ShieldVirusGlyph,
  StethoscopeGlyph,
  TomoGlyph,
  UltrasoundGlyph,
  UterusGlyph,
} from './HealthGlyph';

type GlyphProps = SVGProps<SVGSVGElement>;

function CardiologyGlyph(props: GlyphProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <path
        d="M24 40.5C18.5 36.8 7.5 29.4 7.5 19.6 7.5 13.8 11.7 9.5 17.2 9.5c2.7 0 5.2 1.1 6.8 3.2 1.6-2.1 4.1-3.2 6.8-3.2 5.5 0 9.7 4.3 9.7 10.1 0 9.8-11 17.2-16.5 20.9Z"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 23.5h7.8l2.8-6.2 4.4 12.4 3-8.2 2.4 2h6.6"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DermatologyGlyph(props: GlyphProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <path
        d="M7 17c5.7-4 11.3-4 17 0s11.3 4 17 0M7 25c5.7-4 11.3-4 17 0s11.3 4 17 0M7 33c5.7-4 11.3-4 17 0s11.3 4 17 0"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M31 7v12M27.5 10.5h7"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TraumatologyGlyph(props: GlyphProps) {
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" {...props}>
      <g
        transform="rotate(-42 24 24)"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M15 20h18M15 28h18" />
        <path d="M15 15c-2.4 0-4.4 1.7-4.4 4 0 1 .4 1.8 1.1 2.5-.7.7-1.1 1.5-1.1 2.5 0 2.3 2 4 4.4 4 2.1 0 3.8-1.3 4.3-3.2h9.4c.5 1.9 2.2 3.2 4.3 3.2 2.4 0 4.4-1.7 4.4-4 0-1-.4-1.8-1.1-2.5.7-.7 1.1-1.5 1.1-2.5 0-2.3-2-4-4.4-4-2.1 0-3.8 1.3-4.3 3.2h-9.4C18.8 16.3 17.1 15 15 15Z" />
      </g>
    </svg>
  );
}

const MAP: Record<ServiceContent['icon'], (props: GlyphProps) => JSX.Element> = {
  pediatrics: PediatricsGlyph,
  gynecology: UterusGlyph,
  internal: StethoscopeGlyph,
  preventive: ShieldVirusGlyph,
  cardiology: CardiologyGlyph,
  dermatology: DermatologyGlyph,
  trauma: TraumatologyGlyph,
  lab: LabGlyph,
  ultrasound: UltrasoundGlyph,
  tomography: TomoGlyph,
  xray: RayXGlyph,
  };

export function ServiceGlyph({
  icon,
  className = 'h-10 w-10',
}: {
  icon: ServiceContent['icon'];
  className?: string;
}) {
  const Glyph = MAP[icon] ?? DoctorGlyph;
  return <Glyph className={className} />;
}
