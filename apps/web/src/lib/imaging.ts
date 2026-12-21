export type ImagingModality =
  | 'X_RAY'
  | 'ULTRASOUND'
  | 'CT'
  | 'MRI'
  | 'MAMMOGRAPHY'
  | 'FLUOROSCOPY'
  | 'OTHER';

export type ImagingOrderSource = 'INTERNAL' | 'EXTERNAL' | 'DIRECT';
export type ImagingOrderPriority = 'ROUTINE' | 'URGENT';
export type ImagingOrderStatus =
  | 'REQUESTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type ImagingItemStatus = 'PENDING' | 'ACQUIRED' | 'VALIDATED';

export interface ImagingStudySupply {
  id?: string;
  productId: string;
  quantity: number;
  product?: {
    id: string;
    code: string;
    name: string;
    unit: string;
    stock: number;
    isActive?: boolean;
  } | null;
}

export interface ImagingStudyType {
  id: string;
  code: string;
  name: string;
  modality: ImagingModality;
  category?: string | null;
  bodyPart?: string | null;
  description?: string | null;
  preparationInstructions?: string | null;
  durationMinutes?: number | null;
  turnaroundHours?: number | null;
  requiresMedicalOrder: boolean;
  requiresContrast: boolean;
  requiresPregnancyCheck: boolean;
  price: string | number;
  isActive: boolean;
  serviceCatalogItem?: {
    id: string;
    code: string;
    name: string;
    price: string | number;
    isActive: boolean;
  } | null;
  supplies?: ImagingStudySupply[];
}

export interface ImagingSafetyChecklist {
  pregnancyScreened?: boolean;
  allergiesReviewed?: boolean;
  consentSigned?: boolean;
  contrastAdministered?: boolean;
  notes?: string;
}

export interface ImagingAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByUserId?: string;
  uploadedBy?: { id: string; firstName?: string; lastName?: string } | null;
  createdAt: string;
}

export interface ImagingOrderItem {
  id: string;
  studyTypeId: string;
  studyCode: string;
  studyName: string;
  modality: ImagingModality;
  bodyPart?: string | null;
  unitPrice: string | number;
  status: ImagingItemStatus;
  acquisitionNotes?: string | null;
  safetyChecklist?: ImagingSafetyChecklist | null;
  performedAt?: string | null;
  performedByUserId?: string | null;
  suppliesConsumedAt?: string | null;
  technique?: string | null;
  findings?: string | null;
  impression?: string | null;
  recommendation?: string | null;
  reportNotes?: string | null;
  reportedAt?: string | null;
  reportedByUserId?: string | null;
  validatedAt?: string | null;
  validatedByUserId?: string | null;
  externalStudyUrl?: string | null;
  performedBy?: { id: string; firstName?: string; lastName?: string } | null;
  reportedBy?: { id: string; firstName?: string; lastName?: string } | null;
  validatedBy?: { id: string; firstName?: string; lastName?: string } | null;
  studyType?: ImagingStudyType;
  corrections?: Array<{
    id: string;
    reason: string;
    previousReport?: unknown;
    correctedByUserId?: string;
    correctedBy?: { id: string; firstName?: string; lastName?: string } | null;
    createdAt: string;
  }>;
  attachments?: ImagingAttachment[];
}

export interface ImagingServiceOrder {
  id: string;
  orderNumber: string;
  status: string;
  subtotal?: string | number;
  patientPayable?: string | number;
  paidAmount?: string | number;
  balance?: string | number;
}

export interface ImagingOrder {
  id: string;
  orderNumber: string;
  source: ImagingOrderSource;
  priority: ImagingOrderPriority;
  medicalRecordId?: string | null;
  patientId: string;
  doctorId?: string | null;
  requestedByUserId?: string;
  externalDoctorName?: string | null;
  externalClinicName?: string | null;
  externalOrderReference?: string | null;
  clinicalIndication?: string | null;
  notes?: string | null;
  status: ImagingOrderStatus;
  validatedAt?: string | null;
  validatedByUserId?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  deliveredAt?: string | null;
  deliveredByUserId?: string | null;
  deliveryMethod?: string | null;
  createdAt: string;
  updatedAt: string;
  patient?: {
    id: string;
    firstName?: string;
    lastName?: string;
    dni?: string;
    phone?: string;
    email?: string | null;
    birthDate?: string;
  } | null;
  doctor?: { id: string; firstName?: string; lastName?: string } | null;
  requestedBy?: { id: string; firstName?: string; lastName?: string } | null;
  validatedBy?: { id: string; firstName?: string; lastName?: string } | null;
  cancelledBy?: { id: string; firstName?: string; lastName?: string } | null;
  deliveredBy?: { id: string; firstName?: string; lastName?: string } | null;
  serviceOrder?: ImagingServiceOrder | null;
  items: ImagingOrderItem[];
}

export const IMAGING_MODALITY_LABELS: Record<string, string> = {
  X_RAY: 'Rayos X',
  ULTRASOUND: 'Ecografía',
  CT: 'Tomografía',
  MRI: 'Resonancia magnética',
  MAMMOGRAPHY: 'Mamografía',
  FLUOROSCOPY: 'Fluoroscopía',
  OTHER: 'Otro',
};

export const IMAGING_SOURCE_LABELS: Record<string, string> = {
  INTERNAL: 'Orden interna',
  EXTERNAL: 'Orden externa',
  DIRECT: 'Solicitud directa',
};

export const IMAGING_PRIORITY_LABELS: Record<string, string> = {
  ROUTINE: 'Rutina',
  URGENT: 'Urgente',
};

export const IMAGING_STATUS_LABELS: Record<string, string> = {
  REQUESTED: 'Pendiente de realizar',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Completada',
  CANCELLED: 'Anulada',
};

export const IMAGING_ITEM_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  ACQUIRED: 'Realizado',
  VALIDATED: 'Validado',
};

export const IMAGING_MODALITY_OPTIONS: Array<{
  value: ImagingModality;
  label: string;
}> = Object.entries(IMAGING_MODALITY_LABELS).map(([value, label]) => ({
  value: value as ImagingModality,
  label,
}));

export function imagingStatusColor(status?: string | null) {
  const map: Record<string, string> = {
    REQUESTED: 'bg-amber-100 text-amber-700',
    IN_PROGRESS: 'bg-blue-100 text-blue-700',
    COMPLETED: 'bg-green-100 text-green-700',
    CANCELLED: 'bg-red-100 text-red-700',
    PENDING: 'bg-slate-100 text-slate-600',
    ACQUIRED: 'bg-blue-100 text-blue-700',
    VALIDATED: 'bg-green-100 text-green-700',
  };
  return map[status ?? ''] ?? 'bg-slate-100 text-slate-600';
}

function imagingFullName(
  person?: { firstName?: string; lastName?: string } | null,
) {
  if (!person) return '';
  return `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
}

export function imagingPersonName(
  person?: { firstName?: string; lastName?: string } | null,
) {
  return imagingFullName(person);
}

export function imagingOrderPatientName(order: ImagingOrder) {
  return imagingFullName(order.patient) || order.patient?.dni || 'Paciente';
}

export function imagingPaymentInfo(order: ImagingOrder) {
  const serviceOrder = order.serviceOrder;
  if (!serviceOrder) {
    return {
      label: 'Sin orden de servicio',
      className: 'bg-slate-100 text-slate-600',
      canPerform: false,
    };
  }
  if (serviceOrder.status === 'CANCELLED') {
    return {
      label: 'Orden de servicio anulada',
      className: 'bg-red-100 text-red-700',
      canPerform: false,
    };
  }
  const paid = Number(serviceOrder.paidAmount ?? 0);
  const payable = Number(serviceOrder.patientPayable ?? 0);
  if (serviceOrder.status === 'PAID' || (payable > 0 && paid >= payable)) {
    return {
      label: 'Pagado',
      className: 'bg-green-100 text-green-700',
      canPerform: true,
    };
  }
  if (payable <= 0) {
    return {
      label: 'Cubierto por seguro',
      className: 'bg-blue-100 text-blue-700',
      canPerform: true,
    };
  }
  if (paid > 0 || serviceOrder.status === 'PARTIALLY_PAID') {
    return {
      label: 'Con adelanto',
      className: 'bg-blue-100 text-blue-700',
      canPerform: true,
    };
  }
  return {
    label: 'Pendiente de pago',
    className: 'bg-amber-100 text-amber-700',
    canPerform: false,
  };
}
