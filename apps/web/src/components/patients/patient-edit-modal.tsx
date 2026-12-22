'use client';

import { useState } from 'react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal } from '@/components/ui/modal';
import { Alert } from '@/components/ui/alert';

export interface EditablePatient {
  id: string;
  dni?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  birthDate?: string | null;
  gender?: string | null;
  phone?: string | null;
  email?: string | null;
  maritalStatus?: string | null;
  bloodType?: string | null;
  allergies?: string | null;
  chronicDiseases?: string | null;
  nationality?: string | null;
  occupation?: string | null;
  phone2?: string | null;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  postalCode?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  notes?: string | null;
}

const MARITAL_STATUS_OPTIONS = [
  { value: 'SINGLE', label: 'Soltero/a' },
  { value: 'MARRIED', label: 'Casado/a' },
  { value: 'DIVORCED', label: 'Divorciado/a' },
  { value: 'WIDOWED', label: 'Viudo/a' },
  { value: 'DOMESTIC_PARTNERSHIP', label: 'Unión libre' },
];

const BLOOD_TYPE_OPTIONS = [
  { value: 'UNKNOWN', label: 'Desconocido' },
  { value: 'A_POSITIVE', label: 'A+' },
  { value: 'A_NEGATIVE', label: 'A-' },
  { value: 'B_POSITIVE', label: 'B+' },
  { value: 'B_NEGATIVE', label: 'B-' },
  { value: 'AB_POSITIVE', label: 'AB+' },
  { value: 'AB_NEGATIVE', label: 'AB-' },
  { value: 'O_POSITIVE', label: 'O+' },
  { value: 'O_NEGATIVE', label: 'O-' },
];

function dateInputValue(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function PatientEditModal({
  patient,
  onClose,
  onSaved,
}: {
  patient: EditablePatient;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [dni, setDni] = useState(patient.dni ?? '');
  const [firstName, setFirstName] = useState(patient.firstName ?? '');
  const [lastName, setLastName] = useState(patient.lastName ?? '');
  const [birthDate, setBirthDate] = useState(dateInputValue(patient.birthDate));
  const [gender, setGender] = useState((patient.gender ?? 'MALE').toUpperCase());
  const [phone, setPhone] = useState(patient.phone ?? '');
  const [email, setEmail] = useState(patient.email ?? '');
  const [maritalStatus, setMaritalStatus] = useState(patient.maritalStatus ?? '');
  const [bloodType, setBloodType] = useState(patient.bloodType ?? '');
  const [nationality, setNationality] = useState(patient.nationality ?? '');
  const [occupation, setOccupation] = useState(patient.occupation ?? '');
  const [phone2, setPhone2] = useState(patient.phone2 ?? '');
  const [address, setAddress] = useState(patient.address ?? '');
  const [city, setCity] = useState(patient.city ?? '');
  const [province, setProvince] = useState(patient.province ?? '');
  const [postalCode, setPostalCode] = useState(patient.postalCode ?? '');
  const [emergencyContactName, setEmergencyContactName] = useState(
    patient.emergencyContactName ?? '',
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    patient.emergencyContactPhone ?? '',
  );
  const [emergencyContactRelation, setEmergencyContactRelation] = useState(
    patient.emergencyContactRelation ?? '',
  );
  const [allergies, setAllergies] = useState(patient.allergies ?? '');
  const [chronicDiseases, setChronicDiseases] = useState(
    patient.chronicDiseases ?? '',
  );
  const [notes, setNotes] = useState(patient.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (
      !dni.trim() ||
      !firstName.trim() ||
      !lastName.trim() ||
      !birthDate ||
      !phone.trim()
    ) {
      setError('CI, nombres, apellidos, fecha de nacimiento y teléfono son obligatorios.');
      return;
    }
    const nullable = (value: string) => {
      const trimmed = value.trim();
      return trimmed ? trimmed : null;
    };
    try {
      setSaving(true);
      await api.patients.update(patient.id, {
        dni: dni.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate,
        gender,
        phone: phone.trim(),
        email: nullable(email),
        maritalStatus: maritalStatus || null,
        bloodType: bloodType || null,
        nationality: nullable(nationality),
        occupation: nullable(occupation),
        phone2: nullable(phone2),
        address: nullable(address),
        city: nullable(city),
        province: nullable(province),
        postalCode: nullable(postalCode),
        emergencyContactName: nullable(emergencyContactName),
        emergencyContactPhone: nullable(emergencyContactPhone),
        emergencyContactRelation: nullable(emergencyContactRelation),
        allergies: nullable(allergies),
        chronicDiseases: nullable(chronicDiseases),
        notes: nullable(notes),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error al guardar los datos del paciente',
      );
    } finally {
      setSaving(false);
    }
  }

  const textareaClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100';

  return (
    <Modal open onClose={onClose} title="Editar paciente" size="xl">
      <form onSubmit={submit} className="space-y-5">
        <section>
          <h3 className="mb-3 border-b border-slate-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Datos personales
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">CI *</span>
              <Input value={dni} onChange={(e) => setDni(e.target.value)} required />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Nombres *</span>
              <Input
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Apellidos *</span>
              <Input
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Fecha de nacimiento *
              </span>
              <Input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Género *</span>
              <Select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="MALE">Masculino</option>
                <option value="FEMALE">Femenino</option>
                <option value="OTHER">Otro</option>
              </Select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Estado civil</span>
              <Select
                value={maritalStatus}
                onChange={(e) => setMaritalStatus(e.target.value)}
              >
                <option value="">Sin especificar</option>
                {MARITAL_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Tipo de sangre</span>
              <Select
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
              >
                <option value="">Sin especificar</option>
                {BLOOD_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Nacionalidad</span>
              <Input
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Ocupación</span>
              <Input
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
              />
            </label>
          </div>
        </section>

        <section>
          <h3 className="mb-3 border-b border-slate-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Contacto
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Teléfono *</span>
              <Input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Teléfono secundario
              </span>
              <Input
                type="tel"
                value={phone2}
                onChange={(e) => setPhone2(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Correo electrónico
              </span>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block font-medium text-slate-700">Dirección</span>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Ciudad</span>
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Provincia</span>
              <Input
                value={province}
                onChange={(e) => setProvince(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Código postal
              </span>
              <Input
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
              />
            </label>
          </div>
        </section>

        <section>
          <h3 className="mb-3 border-b border-slate-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Contacto de emergencia
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Nombre</span>
              <Input
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Teléfono</span>
              <Input
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Parentesco / relación
              </span>
              <Input
                value={emergencyContactRelation}
                onChange={(e) => setEmergencyContactRelation(e.target.value)}
              />
            </label>
          </div>
        </section>

        <section>
          <h3 className="mb-3 border-b border-slate-200 pb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Información clínica
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Alergias</span>
              <textarea
                rows={2}
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                className={textareaClass}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                Enfermedades crónicas
              </span>
              <textarea
                rows={2}
                value={chronicDiseases}
                onChange={(e) => setChronicDiseases(e.target.value)}
                className={textareaClass}
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block font-medium text-slate-700">Notas</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={textareaClass}
              />
            </label>
          </div>
        </section>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
