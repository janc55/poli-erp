'use client';

import { useState } from 'react';
import { Tabs } from '@/components/ui/tabs';
import { useAuth } from '@/hooks/useAuth';
import { SpecialtiesTab } from '@/components/admin/specialties-tab';
import { RoomsTab } from '@/components/admin/rooms-tab';
import { ServicesTab } from '@/components/admin/services-tab';
import { LabExamsTab } from '@/components/admin/lab-exams-tab';
import { ImagingStudiesTab } from '@/components/admin/imaging-studies-tab';
import { NewsTab } from '@/components/admin/news-tab';
import { PromotionsTab } from '@/components/admin/promotions-tab';
import { RolesTab } from '@/components/admin/roles-tab';

const TABS = [
  { key: 'specialties', label: 'Especialidades' },
  { key: 'rooms', label: 'Consultorios' },
  { key: 'services', label: 'Servicios' },
  { key: 'lab', label: 'Exámenes de laboratorio' },
  { key: 'imaging', label: 'Estudios de imagenología' },
  { key: 'news', label: 'Noticias' },
  { key: 'promotions', label: 'Promociones' },
  { key: 'roles', label: 'Roles y permisos' },
];

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('specialties');

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Cargando…
      </div>
    );
  }

  const canAccess = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  if (!canAccess) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        No tienes acceso a la administración del sistema.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Administración</h1>
        <p className="mt-1 text-sm text-slate-500">
          Catálogos operativos, roles y permisos del sistema.
        </p>
      </div>

      <Tabs items={TABS} value={tab} onChange={setTab} />

      {tab === 'specialties' ? <SpecialtiesTab /> : null}
      {tab === 'rooms' ? <RoomsTab /> : null}
      {tab === 'services' ? <ServicesTab /> : null}
      {tab === 'lab' ? <LabExamsTab /> : null}
      {tab === 'imaging' ? <ImagingStudiesTab /> : null}
      {tab === 'news' ? <NewsTab /> : null}
      {tab === 'promotions' ? <PromotionsTab /> : null}
      {tab === 'roles' ? <RolesTab canEdit={user.role === 'SUPER_ADMIN'} /> : null}
    </div>
  );
}
