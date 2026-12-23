import type { Role } from './enums';

/** Fechas serializadas por la API (ISO-8601). */
export type IsoDate = string;

export interface AuthUser {
  id: string;
  email: string;
  role: Role | string;
  clinicId: string;
  firstName?: string;
  lastName?: string;
  permissions?: string[];
  mustChangePassword?: boolean;
}

export interface ClinicSettings {
  id: string;
  name: string;
  code: string;
  legalName?: string | null;
  nit?: string | null;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  phone?: string | null;
  email?: string | null;
  currency: string;
  currencySymbol: string;
  locale: string;
  timezone: string;
  nonFiscalFooter: string;
  logoUrl?: string | null;
}

export interface PatientSummary {
  id: string;
  dni: string;
  firstName: string;
  lastName: string;
  birthDate: IsoDate;
  gender: string;
  phone: string;
  email?: string | null;
  isActive: boolean;
}

export interface Patient extends PatientSummary {
  clinicId: string;
  maritalStatus?: string | null;
  nationality?: string | null;
  occupation?: string | null;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  bloodType?: string | null;
  allergies?: string | null;
  chronicDiseases?: string | null;
  notes?: string | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
}

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  dni: string;
  phone?: string | null;
  role: string;
  isActive: boolean;
  mustChangePassword?: boolean;
  lastLogin?: IsoDate | null;
  profile?: {
    title?: string | null;
    licenseNumber?: string | null;
  } | null;
}

export interface DoctorSummary {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  role?: string;
  doctorSchedules?: Array<{
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    slotMinutes?: number;
  }>;
  doctorSpecialties?: Array<{ specialty?: SpecialtySummary }>;
}

export interface SpecialtySummary {
  id: string;
  name: string;
  code: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  code: string;
  floor?: string | null;
}

export interface AppointmentSummary {
  id: string;
  clinicId: string;
  patientId: string;
  doctorId: string;
  specialtyId: string;
  roomId?: string | null;
  dateTime: IsoDate;
  duration: number;
  status: string;
  type: string;
  reason?: string | null;
  patient?: PatientSummary;
  doctor?: DoctorSummary;
  specialty?: SpecialtySummary;
  queueEntry?: QueueEntrySummary | null;
}

export interface QueueEntrySummary {
  id: string;
  appointmentId: string;
  turnNumber: number;
  specialtyId: string;
  status: string;
  checkedInAt: IsoDate;
  calledAt?: IsoDate | null;
  completedAt?: IsoDate | null;
}

export interface RoomOccupancy {
  id: string;
  name: string;
  code: string;
  floor?: string | null;
  isOccupied: boolean;
  current?: {
    id: string;
    patient?: PatientSummary;
    doctor?: DoctorSummary;
    dateTime?: IsoDate;
    status?: string;
  } | null;
}

export interface MedicalRecordSummary {
  id: string;
  clinicId: string;
  patientId: string;
  doctorId: string;
  appointmentId?: string | null;
  visitDate: IsoDate;
  reason?: string | null;
  signedAt?: IsoDate | null;
  isActive: boolean;
  patient?: PatientSummary;
  doctor?: DoctorSummary;
  diagnoses?: Array<{
    cie10Code?: { code: string; description: string };
    code?: string;
    description?: string;
  }>;
}

export interface MedicalRecordVersionSummary {
  id: string;
  medicalRecordId: string;
  version: number;
  snapshot: Record<string, unknown>;
  changeReason?: string | null;
  createdAt: IsoDate;
  changedBy?: { firstName?: string; lastName?: string };
}

export interface PrescriptionSummary {
  id: string;
  medicalRecordId: string;
  patientId: string;
  doctorId: string;
  status: string;
  notes?: string | null;
  createdAt: IsoDate;
  items?: Array<{
    id: string;
    medicationName: string;
    dosage: string;
    frequency: string;
    duration?: string | null;
    quantity?: number | null;
  }>;
}

export interface LabOrderSummary {
  id: string;
  medicalRecordId: string;
  patientId: string;
  doctorId: string;
  status: string;
  notes?: string | null;
  createdAt: IsoDate;
  items?: Array<{
    id: string;
    examTypeId: string;
    examType?: { name: string; code: string };
    result?: Record<string, unknown> | null;
    completedAt?: IsoDate | null;
  }>;
}

export interface ServiceCatalogItemSummary {
  id: string;
  clinicId: string;
  code: string;
  area: 'LABORATORY' | 'IMAGING' | 'CONSULTATION' | 'PROCEDURE' | 'OTHER';
  name: string;
  description?: string | null;
  price: string;
  isActive: boolean;
}

export interface ServiceOrderItem {
  id: string;
  serviceOrderId: string;
  serviceCatalogItemId?: string | null;
  productId?: string | null;
  labExamTypeId?: string | null;
  description: string;
  quantity: number;
  unitPrice: string;
  discount: string;
  total: string;
}

export interface ServiceOrderSummary {
  id: string;
  clinicId: string;
  patientId: string;
  orderNumber: string;
  source: string;
  status: string;
  subtotal: string;
  discount: string;
  insuranceCovered: string;
  patientPayable: string;
  paidAmount: string;
  balance: string;
  createdAt: IsoDate;
  patient?: PatientSummary;
  items?: ServiceOrderItem[];
}

export interface PaymentReceiptSummary {
  id: string;
  clinicId: string;
  serviceOrderId?: string | null;
  patientId: string;
  cashSessionId?: string | null;
  receiptNumber: string;
  currency: string;
  amount: string;
  receivedAmount?: string | null;
  changeAmount?: string | null;
  method: string;
  status: string;
  concept: string;
  issuedAt: IsoDate;
  patient?: PatientSummary;
}

export interface CashSessionSummary {
  id: string;
  cashRegisterId: string;
  openedById: string;
  closedById?: string | null;
  openingAmount: string;
  closingAmount?: string | null;
  expectedAmount?: string | null;
  difference?: string | null;
  status: string;
  openedAt: IsoDate;
  closedAt?: IsoDate | null;
}

export interface CashVoucherSummary {
  id: string;
  clinicId: string;
  cashSessionId: string;
  voucherNumber: string;
  type: string;
  amount: string;
  beneficiary: string;
  concept: string;
  status: string;
  issuedAt: IsoDate;
}

export interface JournalEntryLineSummary {
  id: string;
  lineNumber: number;
  accountId: string;
  accountCode?: string;
  accountName?: string;
  description?: string | null;
  debit: string;
  credit: string;
}

export interface JournalEntrySummary {
  id: string;
  clinicId: string;
  entryNumber: string;
  category: string;
  entryDate: IsoDate;
  description: string;
  status: string;
  totalDebit: string;
  totalCredit: string;
  lines?: JournalEntryLineSummary[];
}

export interface AccountSummary {
  id: string;
  clinicId: string;
  parentId?: string | null;
  code: string;
  name: string;
  level: number;
  type: string;
  normalBalance: string;
  allowMovements: boolean;
  isSystem: boolean;
  isActive: boolean;
  children?: AccountSummary[];
}

export interface DashboardMetrics {
  patientsToday: number;
  appointmentsToday: number;
  waitingQueue: number;
  pendingBilling: number;
  todayRevenue: number;
  activeDoctors: number;
}
