export type LabOrderSource = 'INTERNAL' | 'EXTERNAL' | 'DIRECT';
export type LabOrderPriority = 'ROUTINE' | 'URGENT';
export type LabOrderStatus =
  | 'REQUESTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type LabItemStatus = 'PENDING' | 'ENTERED' | 'VALIDATED';
export type LabResultFlag =
  | 'NORMAL'
  | 'LOW'
  | 'HIGH'
  | 'CRITICAL_LOW'
  | 'CRITICAL_HIGH'
  | 'ABNORMAL';
export type LabValueType = 'NUMBER' | 'TEXT' | 'SELECT' | 'BOOLEAN';

export interface LabAnalyte {
  id: string;
  code: string;
  name: string;
  unit?: string | null;
  valueType: LabValueType;
  options?: string[] | null;
  referenceMin?: string | number | null;
  referenceMax?: string | number | null;
  referenceText?: string | null;
  criticalMin?: string | number | null;
  criticalMax?: string | number | null;
  sortOrder?: number;
}

export interface LabResult {
  id: string;
  analyteId: string;
  analyteCode: string;
  analyteName: string;
  unit?: string | null;
  valueNumeric?: string | number | null;
  valueText?: string | null;
  flag?: LabResultFlag | null;
  referenceText?: string | null;
}

export interface LabExamType {
  id: string;
  code: string;
  loincCode?: string | null;
  name: string;
  category?: string | null;
  sampleType?: string | null;
  method?: string | null;
  price: string | number;
  turnaroundHours?: number | null;
  requiresMedicalOrder: boolean;
  isActive: boolean;
  serviceCatalogItem?: {
    id: string;
    code: string;
    name: string;
    price: string | number;
    isActive: boolean;
  } | null;
  analytes: LabAnalyte[];
  supplies?: Array<{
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
  }>;
}

export interface LabOrderItem {
  id: string;
  examTypeId: string;
  examCode: string;
  examName: string;
  sampleType?: string | null;
  unitPrice: string | number;
  status: LabItemStatus;
  resultNotes?: string | null;
  enteredAt?: string | null;
  validatedAt?: string | null;
  enteredBy?: { id: string; firstName?: string; lastName?: string } | null;
  validatedBy?: { id: string; firstName?: string; lastName?: string } | null;
  results: LabResult[];
  examType?: LabExamType;
  corrections?: Array<{
    id: string;
    reason: string;
    previousResultNotes?: string | null;
    previousResults?: unknown;
    correctedByUserId?: string;
    correctedBy?: { id: string; firstName?: string; lastName?: string } | null;
    createdAt: string;
  }>;
}

export interface LabServiceOrder {
  id: string;
  orderNumber: string;
  status: string;
  subtotal?: string | number;
  patientPayable?: string | number;
  paidAmount?: string | number;
  balance?: string | number;
}

export interface LabOrder {
  id: string;
  orderNumber: string;
  source: LabOrderSource;
  priority: LabOrderPriority;
  medicalRecordId?: string | null;
  patientId: string;
  doctorId?: string | null;
  requestedByUserId?: string;
  externalDoctorName?: string | null;
  externalClinicName?: string | null;
  externalOrderReference?: string | null;
  status: LabOrderStatus;
  notes?: string | null;
  collectedAt?: string | null;
  collectedByUserId?: string | null;
  collectionNotes?: string | null;
  suppliesConsumedAt?: string | null;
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
  collectedBy?: { id: string; firstName?: string; lastName?: string } | null;
  validatedBy?: { id: string; firstName?: string; lastName?: string } | null;
  cancelledBy?: { id: string; firstName?: string; lastName?: string } | null;
  deliveredBy?: { id: string; firstName?: string; lastName?: string } | null;
  serviceOrder?: LabServiceOrder | null;
  items: LabOrderItem[];
}

export const LAB_SOURCE_LABELS: Record<string, string> = {
  INTERNAL: 'Orden interna',
  EXTERNAL: 'Orden externa',
  DIRECT: 'Solicitud directa',
};

export const LAB_PRIORITY_LABELS: Record<string, string> = {
  ROUTINE: 'Rutina',
  URGENT: 'Urgente',
};

export const LAB_STATUS_LABELS: Record<string, string> = {
  REQUESTED: 'Pendiente de muestra',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Completada',
  CANCELLED: 'Anulada',
};

export const LAB_ITEM_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  ENTERED: 'Resultados ingresados',
  VALIDATED: 'Validado',
};

export const LAB_FLAG_LABELS: Record<string, string> = {
  NORMAL: 'Normal',
  LOW: 'Bajo',
  HIGH: 'Alto',
  CRITICAL_LOW: 'Crítico bajo',
  CRITICAL_HIGH: 'Crítico alto',
  ABNORMAL: 'Anormal',
};

export function labStatusColor(status?: string | null) {
  const map: Record<string, string> = {
    REQUESTED: 'bg-amber-100 text-amber-700',
    IN_PROGRESS: 'bg-blue-100 text-blue-700',
    COMPLETED: 'bg-green-100 text-green-700',
    CANCELLED: 'bg-red-100 text-red-700',
    PENDING: 'bg-slate-100 text-slate-600',
    ENTERED: 'bg-blue-100 text-blue-700',
    VALIDATED: 'bg-green-100 text-green-700',
  };
  return map[status ?? ''] ?? 'bg-slate-100 text-slate-600';
}

export function labFlagColor(flag?: string | null) {
  const map: Record<string, string> = {
    NORMAL: 'text-green-700 bg-green-50',
    LOW: 'text-amber-700 bg-amber-50',
    HIGH: 'text-amber-700 bg-amber-50',
    CRITICAL_LOW: 'text-red-700 bg-red-50',
    CRITICAL_HIGH: 'text-red-700 bg-red-50',
    ABNORMAL: 'text-red-700 bg-red-50',
  };
  return map[flag ?? ''] ?? 'text-slate-600 bg-slate-50';
}

export function labPaymentInfo(order: LabOrder) {
  const serviceOrder = order.serviceOrder;
  if (!serviceOrder) {
    return {
      label: 'Sin orden de servicio',
      className: 'bg-slate-100 text-slate-600',
      canCollect: false,
    };
  }
  if (serviceOrder.status === 'CANCELLED') {
    return {
      label: 'Orden de servicio anulada',
      className: 'bg-red-100 text-red-700',
      canCollect: false,
    };
  }
  const paid = Number(serviceOrder.paidAmount ?? 0);
  const payable = Number(serviceOrder.patientPayable ?? 0);
  if (serviceOrder.status === 'PAID' || (payable > 0 && paid >= payable)) {
    return {
      label: 'Pagado',
      className: 'bg-green-100 text-green-700',
      canCollect: true,
    };
  }
  if (payable <= 0) {
    return {
      label: 'Cubierto por seguro',
      className: 'bg-blue-100 text-blue-700',
      canCollect: true,
    };
  }
  if (paid > 0 || serviceOrder.status === 'PARTIALLY_PAID') {
    return {
      label: 'Con adelanto',
      className: 'bg-blue-100 text-blue-700',
      canCollect: true,
    };
  }
  return {
    label: 'Pendiente de pago',
    className: 'bg-amber-100 text-amber-700',
    canCollect: false,
  };
}

export function fullName(
  person?: { firstName?: string; lastName?: string } | null,
) {
  if (!person) return '';
  return `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim();
}

export function labOrderPatientName(order: LabOrder) {
  return fullName(order.patient) || order.patient?.dni || 'Paciente';
}
