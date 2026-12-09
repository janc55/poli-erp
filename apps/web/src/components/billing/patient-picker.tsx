'use client';

import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Input } from '@/components/ui/input';

export interface PickedPatient {
  id: string;
  firstName: string;
  lastName: string;
  dni?: string;
}

export function PatientPicker({
  value,
  onChange,
  label = 'Paciente',
}: {
  value: PickedPatient | null;
  onChange: (patient: PickedPatient | null) => void;
  label?: string;
}) {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<PickedPatient[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (value) return;
    const timer = setTimeout(async () => {
      if (query.trim().length < 2) {
        setOptions([]);
        return;
      }
      setLoading(true);
      try {
        const response = await api.patients.search(query.trim());
        setOptions((response.data ?? []) as PickedPatient[]);
      } catch {
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, value]);

  if (value) {
    return (
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
        <div className="flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
          <span className="text-sm font-medium text-slate-900">
            {value.firstName} {value.lastName}
            {value.dni ? <span className="ml-2 text-xs text-slate-500">CI {value.dni}</span> : null}
          </span>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setQuery('');
            }}
            className="rounded p-1 text-slate-500 hover:bg-slate-200"
            aria-label="Cambiar paciente"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar por nombre o DNI..."
          className="pl-9"
          autoComplete="off"
        />
      </div>
      {loading ? <p className="mt-1 text-xs text-slate-500">Buscando...</p> : null}
      {options.length > 0 ? (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {options.map((patient) => (
            <li key={patient.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(patient);
                  setOptions([]);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
              >
                <span className="font-medium text-slate-900">
                  {patient.firstName} {patient.lastName}
                </span>
                <span className="text-xs text-slate-500">{patient.dni}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
