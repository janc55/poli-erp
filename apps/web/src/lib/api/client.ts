import type {
  ApiResponse,
  AppointmentSummary,
  AuthUser,
  DoctorSummary,
  LoginRequest,
  LoginResponse,
  MedicalRecordSummary,
  MedicalRecordVersionSummary,
  PaginatedResponse,
  Patient,
  PatientSummary,
  QueueEntrySummary,
  RoomOccupancy,
  RoomSummary,
  SpecialtySummary,
  UserSummary,
} from '@poli-erp/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const BASE = `${API_URL}/api`;

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('refreshToken');
}

function setAccessCookie(token: string | null) {
  if (typeof document === 'undefined') return;
  if (token === null) {
    document.cookie = `poli_auth=; Path=/; Max-Age=0; SameSite=Lax`;
  } else {
    document.cookie = `poli_auth=${encodeURIComponent(token)}; Path=/; Max-Age=86400; SameSite=Lax`;
  }
}

function clearAuth() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  setAccessCookie(null);
}

async function rawRequest<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });

  if (res.status === 401 && retry && getRefreshToken()) {
    // Intentar refresh
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return rawRequest<T>(path, options, false);
    }
    clearAuth();
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
    throw new Error('Sesión expirada');
  }

  if (!res.ok) {
    let message = `API error: ${res.status}`;
    try {
      const body = await res.json();
      if (body?.message) {
        message = typeof body.message === 'string' ? body.message : body.message.join(', ');
      }
    } catch {}
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

async function refreshAccessToken(): Promise<boolean> {
  const rt = getRefreshToken();
  if (!rt) return false;
  try {
    const res = await fetch(`${BASE}/auth/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { accessToken: string };
    localStorage.setItem('accessToken', data.accessToken);
    setAccessCookie(data.accessToken);
    window.dispatchEvent(
      new CustomEvent('poli-auth-refreshed', {
        detail: { accessToken: data.accessToken },
      }),
    );
    return true;
  } catch {
    return false;
  }
}

// ───── API ──────────────────────────────────────────────────────────
export const api = {
  // Auth
  auth: {
    login: (data: LoginRequest) =>
      rawRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      }, false),
    me: () => rawRequest<AuthUser>('/auth/me'),
    forgotPassword: (email: string) =>
      rawRequest<{ message: string; debugToken?: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        },
        false,
      ),
    resetPassword: (token: string, newPassword: string) =>
      rawRequest<{ message: string }>(
        '/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({ token, newPassword }),
        },
        false,
      ),
    logout: (refreshToken: string) =>
      rawRequest<{ message: string }>('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      }),
    changePassword: (currentPassword: string, newPassword: string) =>
      rawRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
  },

  // Patients
  patients: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<PatientSummary>>(
        `/patients${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    search: (q: string) =>
      rawRequest<ApiResponse<PatientSummary[]>>(
        `/patients/search?q=${encodeURIComponent(q)}`,
      ),
    get: (id: string) => rawRequest<ApiResponse<Patient>>(`/patients/${id}`),
    create: (data: object) =>
      rawRequest<ApiResponse<Patient>>('/patients', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: object) =>
      rawRequest<ApiResponse<Patient>>(`/patients/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deactivate: (id: string) =>
      rawRequest<ApiResponse<{ message: string }>>(`/patients/${id}/deactivate`, {
        method: 'PATCH',
      }),
    timeline: (id: string) =>
      rawRequest<
        ApiResponse<{
          appointments: unknown[];
          medicalRecords: unknown[];
          billings: unknown[];
        }>
      >(`/patients/${id}/timeline`),
  },

  // Appointments
  appointments: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<AppointmentSummary>>(
        `/appointments${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    today: () =>
      rawRequest<
        ApiResponse<AppointmentSummary[]> & {
          summary?: Record<string, number>;
        }
      >('/appointments/today'),
    get: (id: string) =>
      rawRequest<ApiResponse<AppointmentSummary>>(`/appointments/${id}`),
    availability: (doctorId: string, date: string) =>
      rawRequest<
        ApiResponse<{
          date: string;
          isHoliday: boolean;
          schedules: unknown[];
          bookedAppointments: unknown[];
        }>
      >(`/appointments/availability?doctorId=${doctorId}&date=${date}`),
    waitingList: () =>
      rawRequest<ApiResponse<AppointmentSummary[]>>('/appointments/waiting-list'),
    create: (data: object) =>
      rawRequest<ApiResponse<AppointmentSummary>>('/appointments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: object) =>
      rawRequest<ApiResponse<AppointmentSummary>>(`/appointments/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    cancel: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/appointments/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    reschedule: (id: string, newDateTime: string, reason?: string) =>
      rawRequest<ApiResponse<unknown>>(`/appointments/${id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ newDateTime, reason }),
      }),
    checkIn: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/appointments/${id}/check-in`, { method: 'POST' }),
    confirm: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/appointments/${id}/confirm`, { method: 'POST' }),
  },

  // Queue
  queue: {
    list: (specialtyId?: string) =>
      rawRequest<ApiResponse<QueueEntrySummary[]>>(
        `/queue${specialtyId ? `?specialtyId=${specialtyId}` : ''}`,
      ),
    occupancy: () =>
      rawRequest<ApiResponse<RoomOccupancy[]>>('/queue/occupancy'),
    call: (id: string) => rawRequest(`/queue/${id}/call`, { method: 'POST' }),
    complete: (id: string, notes?: string) =>
      rawRequest(`/queue/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ status: 'DONE', notes }),
      }),
    noShow: (id: string, notes?: string) =>
      rawRequest(`/queue/${id}/no-show`, {
        method: 'POST',
        body: JSON.stringify({ status: 'NO_SHOW', notes }),
      }),
  },

  // Medical Records
  medicalRecords: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<MedicalRecordSummary>>(
        `/medical-records${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    get: (id: string) =>
      rawRequest<ApiResponse<MedicalRecordSummary>>(`/medical-records/${id}`),
    byPatient: (patientId: string) =>
      rawRequest<ApiResponse<MedicalRecordSummary[]>>(
        `/medical-records/patient/${patientId}`,
      ),
    versions: (id: string) =>
      rawRequest<ApiResponse<MedicalRecordVersionSummary[]>>(
        `/medical-records/${id}/versions`,
      ),
    create: (data: object) =>
      rawRequest<ApiResponse<MedicalRecordSummary>>('/medical-records', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: object) =>
      rawRequest<ApiResponse<MedicalRecordSummary>>(`/medical-records/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    sign: (id: string, signatureUrl: string) =>
      rawRequest<ApiResponse<MedicalRecordSummary>>(`/medical-records/${id}/sign`, {
        method: 'PATCH',
        body: JSON.stringify({ signatureUrl }),
      }),
  },

  // Billing
  billing: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<ApiResponse<unknown[]>>(
        `/billing${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/billing/${id}`),
    byInvoiceNumber: (number: string) =>
      rawRequest<ApiResponse<unknown>>(`/billing/invoice/${number}`),
    create: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/billing', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/billing/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    pay: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/billing/${id}/pay`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    cancel: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/billing/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
  },

  // Service catalog
  serviceCatalog: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/service-catalog${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/service-catalog/${id}`),
    create: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/service-catalog', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/service-catalog/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deactivate: (id: string) =>
      rawRequest(`/service-catalog/${id}/deactivate`, { method: 'PATCH' }),
    activate: (id: string) =>
      rawRequest(`/service-catalog/${id}/activate`, { method: 'PATCH' }),
  },

  // Service orders
  serviceOrders: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/service-orders${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    get: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/service-orders/${id}`),
    create: (data: unknown) =>
      rawRequest<ApiResponse<unknown> & { order?: unknown }>('/service-orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    fromAppointment: (appointmentId: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(
        `/service-orders/from-appointment/${appointmentId}`,
        { method: 'POST', body: JSON.stringify(data) },
      ),
    fromLabOrder: (labOrderId: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(
        `/service-orders/from-lab-order/${labOrderId}`,
        { method: 'POST', body: JSON.stringify(data) },
      ),
    fromImagingOrder: (imagingOrderId: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(
        `/service-orders/from-imaging-order/${imagingOrderId}`,
        { method: 'POST', body: JSON.stringify(data) },
      ),
    fromPrescription: (prescriptionId: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(
        `/service-orders/from-prescription/${prescriptionId}`,
        { method: 'POST', body: JSON.stringify(data) },
      ),
    cancel: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/service-orders/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
  },

  // Receipts
  receipts: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/receipts${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/receipts/${id}`),
    create: (data: unknown) =>
      rawRequest<ApiResponse<unknown> & { order?: unknown }>('/receipts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    voidReceipt: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/receipts/${id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
  },

  // Cash sessions
  cash: {
    list: () => rawRequest<ApiResponse<unknown[]>>('/cash-sessions'),
    active: () => rawRequest<ApiResponse<unknown[]>>('/cash-sessions/active'),
    registers: () => rawRequest<ApiResponse<unknown[]>>('/cash-sessions/cash-registers'),
    open: (data: { cashRegisterId: string; openingAmount: number; notes?: string }) =>
      rawRequest<ApiResponse<unknown>>('/cash-sessions/open', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    close: (id: string, data: { closingAmount: number; notes?: string }) =>
      rawRequest<ApiResponse<unknown>>(`/cash-sessions/${id}/close`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    report: (id: string) =>
      rawRequest<ApiResponse<unknown> & { summary?: unknown }>(
        `/cash-sessions/${id}/report`,
      ),
    vouchers: (sessionId: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/cash-sessions/${sessionId}/vouchers`),
    createVoucher: (sessionId: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/cash-sessions/${sessionId}/vouchers`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    voidVoucher: (voucherId: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(
        `/cash-sessions/vouchers/${voucherId}/void`,
        { method: 'POST', body: JSON.stringify({ reason }) },
      ),
  },

  // Clinic settings
  clinic: {
    settings: () => rawRequest<ApiResponse<unknown>>('/clinic/settings'),
    updateSettings: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/clinic/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },

  // Patient documents
  documents: {
    byPatient: (patientId: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/documents/patient/${patientId}`),
    remove: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/documents/${id}`, { method: 'DELETE' }),
  },

  // Users
  users: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<UserSummary>>(
        `/users${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    doctors: () => rawRequest<ApiResponse<DoctorSummary[]>>('/users/doctors'),
    get: (id: string) =>
      rawRequest<ApiResponse<UserSummary>>(`/users/${id}`),
    create: (data: object) =>
      rawRequest<ApiResponse<UserSummary>>('/users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: object) =>
      rawRequest<ApiResponse<UserSummary>>(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deactivate: (id: string) =>
      rawRequest(`/users/${id}/deactivate`, { method: 'PATCH' }),
    activate: (id: string) =>
      rawRequest(`/users/${id}/activate`, { method: 'PATCH' }),
    setSchedules: (
      id: string,
      schedules: Array<{
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        slotMinutes?: number;
      }>,
    ) =>
      rawRequest(`/users/${id}/schedules`, {
        method: 'POST',
        body: JSON.stringify({ schedules }),
      }),
  },

  // Specialties
  specialties: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<ApiResponse<SpecialtySummary[]>>(
        `/specialties${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    create: (data: unknown) =>
      rawRequest('/specialties', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) =>
      rawRequest(`/specialties/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deactivate: (id: string) =>
      rawRequest(`/specialties/${id}/deactivate`, { method: 'PATCH' }),
    activate: (id: string) =>
      rawRequest(`/specialties/${id}/activate`, { method: 'PATCH' }),
  },

  // Rooms
  rooms: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<ApiResponse<RoomSummary[]>>(
        `/rooms${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    create: (data: unknown) =>
      rawRequest('/rooms', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: unknown) =>
      rawRequest(`/rooms/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deactivate: (id: string) =>
      rawRequest(`/rooms/${id}/deactivate`, { method: 'PATCH' }),
    activate: (id: string) =>
      rawRequest(`/rooms/${id}/activate`, { method: 'PATCH' }),
  },

  // Roles y permisos
  roles: {
    list: () => rawRequest<ApiResponse<unknown[]>>('/roles'),
    permissions: () => rawRequest<ApiResponse<unknown[]>>('/permissions'),
    updatePermissions: (role: string, permissionCodes: string[]) =>
      rawRequest<ApiResponse<unknown>>(`/roles/${role}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionCodes }),
      }),
  },

  // Notificaciones por email
  notifications: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/notifications${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    retry: (id: string) =>
      rawRequest(`/notifications/${id}/retry`, { method: 'POST' }),
    resendConfirmation: (appointmentId: string) =>
      rawRequest(`/notifications/appointments/${appointmentId}/confirmation`, {
        method: 'POST',
      }),
  },

  // CIE-10
  cie10: {
    list: (params?: { search?: string; page?: number; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set('search', params.search);
      if (params?.page) qs.set('page', String(params.page));
      if (params?.limit) qs.set('limit', String(params.limit));
      const q = qs.toString();
      return rawRequest<ApiResponse<unknown[]>>(`/cie10${q ? `?${q}` : ''}`);
    },
    search: (q: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/cie10/search?q=${encodeURIComponent(q)}`),
  },

  // Inventory
  inventory: {
    products: (params?: Record<string, string | number>) =>
      rawRequest<ApiResponse<unknown[]>>(
        `/inventory/products${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    product: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/products/${id}`),
    lowStock: () => rawRequest<ApiResponse<unknown[]>>('/inventory/products/low-stock'),
    expiring: (days = 30) =>
      rawRequest<ApiResponse<unknown[]>>(`/inventory/products/expiring?days=${days}`),
    movements: (productId: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/inventory/movements/product/${productId}`),
    createProduct: (data: unknown) =>
      rawRequest('/inventory/products', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    createMovement: (data: unknown) =>
      rawRequest('/inventory/movements', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    createBatch: (data: unknown) =>
      rawRequest('/inventory/batches', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    suppliers: () => rawRequest<ApiResponse<unknown[]>>('/inventory/suppliers'),
    createSupplier: (data: unknown) =>
      rawRequest('/inventory/suppliers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    exportProducts: () =>
      downloadFile('/inventory/products/export', 'inventario.xlsx'),
    importProducts: (formData: FormData) =>
      uploadFile<ApiResponse<unknown>>('/inventory/products/import', formData),
    importSuppliers: (formData: FormData) =>
      uploadFile<ApiResponse<unknown>>('/inventory/suppliers/import', formData),
    purchaseOrders: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/inventory/purchase-orders${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    purchaseOrder: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/purchase-orders/${id}`),
    createPurchaseOrder: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/inventory/purchase-orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    placePurchaseOrder: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/purchase-orders/${id}/order`, {
        method: 'POST',
      }),
    receivePurchaseOrder: (id: string, data?: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/purchase-orders/${id}/receive`, {
        method: 'POST',
        body: JSON.stringify(data ?? {}),
      }),
    cancelPurchaseOrder: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/purchase-orders/${id}/cancel`, {
        method: 'POST',
      }),
    counts: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/inventory/counts${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    count: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/counts/${id}`),
    createCount: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/inventory/counts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateCount: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/counts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    applyCount: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/counts/${id}/apply`, {
        method: 'POST',
      }),
    cancelCount: (id: string) =>
      rawRequest<ApiResponse<unknown>>(`/inventory/counts/${id}/cancel`, {
        method: 'POST',
      }),
  },

  // Insurance
  insurance: {
    providers: () => rawRequest<ApiResponse<unknown[]>>('/insurance/providers'),
    agreements: (providerId: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/insurance/providers/${providerId}/agreements`),
    patientInsurances: (patientId: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/insurance/patients/${patientId}`),
    createProvider: (data: unknown) =>
      rawRequest('/insurance/providers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    addToPatient: (patientId: string, data: unknown) =>
      rawRequest(`/insurance/patients/${patientId}`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  // Prescriptions
  prescriptions: {
    list: () => rawRequest<ApiResponse<unknown[]>>('/prescriptions'),
    byPatient: (patientId: string) =>
      rawRequest<ApiResponse<unknown[]>>(`/prescriptions/patient/${patientId}`),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/prescriptions/${id}`),
    create: (data: unknown) =>
      rawRequest('/prescriptions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    dispense: (id: string) =>
      rawRequest(`/prescriptions/${id}/dispense`, { method: 'POST' }),
  },

  // Contenido del sitio web
  siteContent: {
    newsList: (params?: Record<string, string | number>) =>
      rawRequest<
        ApiResponse<unknown[]> & {
          meta?: { total: number; page: number; limit: number; totalPages: number };
        }
      >(
        `/site-content/news${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    createNews: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/site-content/news', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateNews: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/site-content/news/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deleteNews: (id: string) =>
      rawRequest(`/site-content/news/${id}`, { method: 'DELETE' }),
    promotionsList: (params?: Record<string, string | number>) =>
      rawRequest<
        ApiResponse<unknown[]> & {
          meta?: { total: number; page: number; limit: number; totalPages: number };
        }
      >(
        `/site-content/promotions${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    createPromotion: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/site-content/promotions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updatePromotion: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/site-content/promotions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deletePromotion: (id: string) =>
      rawRequest(`/site-content/promotions/${id}`, { method: 'DELETE' }),
  },

  // Lab orders
  lab: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<
        ApiResponse<unknown[]> & {
          meta?: { total: number; page: number; limit: number; totalPages: number };
          summary?: {
            requested: number;
            inProgress: number;
            completed: number;
            cancelled: number;
            all: number;
          };
        }
      >(
        `/lab-orders${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    pending: () => rawRequest<ApiResponse<unknown[]>>('/lab-orders/pending'),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/lab-orders/${id}`),
    examTypes: (includeInactive = false) =>
      rawRequest<ApiResponse<unknown[]>>(
        `/lab-orders/exam-types${includeInactive ? '?includeInactive=true' : ''}`,
      ),
    create: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/lab-orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    collect: (id: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(`/lab-orders/${id}/collect`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    recordResults: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/lab-orders/${id}/results`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    validate: (id: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(`/lab-orders/${id}/validate`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    correctResults: (id: string, itemId: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(
        `/lab-orders/${id}/items/${itemId}/correct`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    cancel: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/lab-orders/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    deliver: (id: string, method = 'PRINT') =>
      rawRequest<ApiResponse<unknown>>(`/lab-orders/${id}/deliver`, {
        method: 'POST',
        body: JSON.stringify({ method }),
      }),
    createExamType: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/lab-orders/exam-types', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateExamType: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/lab-orders/exam-types/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deactivateExamType: (id: string) =>
      rawRequest(`/lab-orders/exam-types/${id}/deactivate`, { method: 'PATCH' }),
    activateExamType: (id: string) =>
      rawRequest(`/lab-orders/exam-types/${id}/activate`, { method: 'PATCH' }),
    importExamTypes: (formData: FormData) =>
      uploadFile<ApiResponse<unknown>>('/lab-orders/exam-types/import', formData),
  },

  // Imaging orders
  imaging: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<
        ApiResponse<unknown[]> & {
          meta?: { total: number; page: number; limit: number; totalPages: number };
          summary?: {
            requested: number;
            inProgress: number;
            completed: number;
            cancelled: number;
            all: number;
          };
        }
      >(
        `/imaging-orders${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    pending: () => rawRequest<ApiResponse<unknown[]>>('/imaging-orders/pending'),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/imaging-orders/${id}`),
    studyTypes: (includeInactive = false) =>
      rawRequest<ApiResponse<unknown[]>>(
        `/imaging-orders/study-types${includeInactive ? '?includeInactive=true' : ''}`,
      ),
    create: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/imaging-orders', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    acquire: (id: string, itemId: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(
        `/imaging-orders/${id}/items/${itemId}/acquire`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    saveReport: (id: string, itemId: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(
        `/imaging-orders/${id}/items/${itemId}/report`,
        {
          method: 'PUT',
          body: JSON.stringify(data),
        },
      ),
    validate: (id: string, data: unknown = {}) =>
      rawRequest<ApiResponse<unknown>>(`/imaging-orders/${id}/validate`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    correctReport: (id: string, itemId: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(
        `/imaging-orders/${id}/items/${itemId}/correct`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    cancel: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/imaging-orders/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    deliver: (id: string, method = 'PRINT') =>
      rawRequest<ApiResponse<unknown>>(`/imaging-orders/${id}/deliver`, {
        method: 'POST',
        body: JSON.stringify({ method }),
      }),
    uploadAttachment: (id: string, itemId: string, formData: FormData) =>
      uploadFile<ApiResponse<unknown>>(
        `/imaging-orders/${id}/items/${itemId}/attachments`,
        formData,
      ),
    deleteAttachment: (id: string, attachmentId: string) =>
      rawRequest<ApiResponse<unknown>>(
        `/imaging-orders/${id}/attachments/${attachmentId}`,
        { method: 'DELETE' },
      ),
    createStudyType: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/imaging-orders/study-types', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateStudyType: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/imaging-orders/study-types/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    deactivateStudyType: (id: string) =>
      rawRequest(`/imaging-orders/study-types/${id}/deactivate`, {
        method: 'PATCH',
      }),
    activateStudyType: (id: string) =>
      rawRequest(`/imaging-orders/study-types/${id}/activate`, {
        method: 'PATCH',
      }),
    importStudyTypes: (formData: FormData) =>
      uploadFile<ApiResponse<unknown>>(
        '/imaging-orders/study-types/import',
        formData,
      ),
  },

  // Accounting
  accounting: {
    accounts: (params?: Record<string, string | number | boolean>) =>
      rawRequest<ApiResponse<unknown[]>>(
        `/accounting/accounts${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
      ),
    createAccount: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/accounting/accounts', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    updateAccount: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/accounting/accounts/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    seedAccounts: () =>
      rawRequest<ApiResponse<unknown>>('/accounting/accounts/seed-default', {
        method: 'POST',
      }),
    costCenters: () =>
      rawRequest<ApiResponse<unknown[]>>('/accounting/cost-centers'),
    createCostCenter: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/accounting/cost-centers', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    mappings: () => rawRequest<ApiResponse<unknown[]>>('/accounting/mappings'),
    updateMapping: (eventCode: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(
        `/accounting/mappings/${encodeURIComponent(eventCode)}`,
        { method: 'PUT', body: JSON.stringify(data) },
      ),
    fiscalYears: () =>
      rawRequest<ApiResponse<unknown[]>>('/accounting/fiscal-years'),
    createFiscalYear: (data: unknown) =>
      rawRequest<ApiResponse<unknown>>('/accounting/fiscal-years', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    closePeriod: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/accounting/periods/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    reopenPeriod: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/accounting/periods/${id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    closingPreview: (fiscalYearId: string) =>
      rawRequest<ApiResponse<unknown>>(
        `/accounting/fiscal-years/${fiscalYearId}/closing-preview`,
      ),
    closeFiscalYear: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/accounting/fiscal-years/${id}/close`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    reopenFiscalYear: (id: string, reason: string) =>
      rawRequest<ApiResponse<unknown>>(`/accounting/fiscal-years/${id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    journalEntries: {
      list: (params?: Record<string, string | number>) =>
        rawRequest<PaginatedResponse<unknown>>(
          `/accounting/journal-entries${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
        ),
      get: (id: string) =>
        rawRequest<ApiResponse<unknown>>(`/accounting/journal-entries/${id}`),
      create: (data: unknown) =>
        rawRequest<ApiResponse<unknown>>('/accounting/journal-entries', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      update: (id: string, data: unknown) =>
        rawRequest<ApiResponse<unknown>>(`/accounting/journal-entries/${id}`, {
          method: 'PUT',
          body: JSON.stringify(data),
        }),
      post: (id: string) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/journal-entries/${id}/post`,
          { method: 'POST' },
        ),
      reverse: (id: string, reason: string) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/journal-entries/${id}/reverse`,
          { method: 'POST', body: JSON.stringify({ reason }) },
        ),
      remove: (id: string) =>
        rawRequest<ApiResponse<unknown>>(`/accounting/journal-entries/${id}`, {
          method: 'DELETE',
        }),
    },
    receivables: {
      list: (params?: Record<string, string | number>) =>
        rawRequest<PaginatedResponse<unknown>>(
          `/accounting/receivables${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
        ),
      create: (data: unknown) =>
        rawRequest<ApiResponse<unknown>>('/accounting/receivables', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      pay: (id: string, data: unknown) =>
        rawRequest<ApiResponse<unknown>>(`/accounting/receivables/${id}/pay`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),
    },
    payables: {
      list: (params?: Record<string, string | number>) =>
        rawRequest<PaginatedResponse<unknown>>(
          `/accounting/payables${params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''}`,
        ),
      create: (data: unknown) =>
        rawRequest<ApiResponse<unknown>>('/accounting/payables', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      pay: (id: string, data: unknown) =>
        rawRequest<ApiResponse<unknown>>(`/accounting/payables/${id}/pay`, {
          method: 'POST',
          body: JSON.stringify(data),
        }),
    },
    bankAccounts: {
      list: () => rawRequest<ApiResponse<unknown[]>>('/accounting/bank-accounts'),
      create: (data: unknown) =>
        rawRequest<ApiResponse<unknown>>('/accounting/bank-accounts', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
      reconciliations: (id: string) =>
        rawRequest<ApiResponse<unknown[]>>(
          `/accounting/bank-accounts/${id}/reconciliations`,
        ),
      reconcile: (id: string, data: unknown) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/bank-accounts/${id}/reconcile`,
          { method: 'POST', body: JSON.stringify(data) },
        ),
    },
    reports: {
      generalLedger: (params: Record<string, string>) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/reports/general-ledger?${new URLSearchParams(params).toString()}`,
        ),
      trialBalance: (params: Record<string, string>) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/reports/trial-balance?${new URLSearchParams(params).toString()}`,
        ),
      incomeStatement: (params: Record<string, string>) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/reports/income-statement?${new URLSearchParams(params).toString()}`,
        ),
      balanceSheet: (params: Record<string, string>) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/reports/balance-sheet?${new URLSearchParams(params).toString()}`,
        ),
      summary: (params: Record<string, string>) =>
        rawRequest<ApiResponse<unknown>>(
          `/accounting/reports/summary?${new URLSearchParams(params).toString()}`,
        ),
    },
  },

  // Auditoría
  audit: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/audit${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
  },

  // Buzón de contactos del sitio público
  contacts: {
    list: (params?: Record<string, string | number>) =>
      rawRequest<PaginatedResponse<unknown>>(
        `/contacts${
          params
            ? '?' + new URLSearchParams(params as Record<string, string>).toString()
            : ''
        }`,
      ),
    get: (id: string) => rawRequest<ApiResponse<unknown>>(`/contacts/${id}`),
    update: (id: string, data: unknown) =>
      rawRequest<ApiResponse<unknown>>(`/contacts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },

  // Reportes
  reports: {
    dashboard: () =>
      rawRequest<ApiResponse<{
        patientsToday: number;
        appointmentsToday: number;
        waitingQueue: number;
        pendingBilling: number | null;
        todayRevenue: number | null;
        activeDoctors: number;
        newPatientsToday: number | null;
        pendingLabOrders: number;
        pendingImagingOrders: number;
        appointmentsByStatus: {
          scheduled: number;
          confirmed: number;
          checkedIn: number;
          inProgress: number;
          completed: number;
          cancelled: number;
          noShow: number;
        };
      }>>('/reports/dashboard'),
    byDate: (start: string, end: string, groupBy: 'day' | 'week' | 'month' = 'day') =>
      rawRequest<ApiResponse<unknown[]>>(
        `/reports/appointments/by-date?start=${start}&end=${end}&groupBy=${groupBy}`,
      ),
    doctorProductivity: (start?: string, end?: string) => {
      const qs = new URLSearchParams();
      if (start) qs.set('start', start);
      if (end) qs.set('end', end);
      const q = qs.toString();
      return rawRequest<ApiResponse<unknown[]>>(
        `/reports/doctors/productivity${q ? `?${q}` : ''}`,
      );
    },
    financial: (start: string, end: string) =>
      rawRequest<ApiResponse<unknown>>(
        `/reports/financial?start=${start}&end=${end}`,
      ),
    clinical: (start: string, end: string) =>
      rawRequest<ApiResponse<unknown[]>>(
        `/reports/clinical?start=${start}&end=${end}`,
      ),
    laboratory: (start: string, end: string) =>
      rawRequest<ApiResponse<unknown>>(
        `/reports/laboratory?start=${start}&end=${end}`,
      ),
    imaging: (start: string, end: string) =>
      rawRequest<ApiResponse<unknown>>(
        `/reports/imaging?start=${start}&end=${end}`,
      ),
    exportReport: (
      type:
        | 'appointments-by-date'
        | 'doctor-productivity'
        | 'financial'
        | 'clinical'
        | 'laboratory'
        | 'imaging'
        | 'invoices',
      params: Record<string, string | undefined> = {},
    ) => {
      const qs = new URLSearchParams({ type });
      for (const [key, value] of Object.entries(params)) {
        if (value) qs.set(key, value);
      }
      return downloadFile(
        `/reports/export?${qs.toString()}`,
        `reporte-${type}.xlsx`,
      );
    },
  },
};

async function authorizedFetch(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<Response> {
  const token = getToken();
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });

  if (response.status === 401 && retry && getRefreshToken()) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return authorizedFetch(path, options, false);
  }

  if (!response.ok) {
    let message = `API error: ${response.status}`;
    try {
      const body = await response.json();
      if (body?.message) {
        message =
          typeof body.message === 'string'
            ? body.message
            : body.message.join(', ');
      }
    } catch {}
    throw new Error(message);
  }

  return response;
}

function filenameFromDisposition(header: string | null, fallback: string) {
  if (!header) return fallback;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {}
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain?.[1] ?? fallback;
}

/** Descarga un archivo autenticado y dispara el guardado en el navegador. */
export async function downloadFile(
  path: string,
  fallbackName = 'documento.pdf',
): Promise<string> {
  const response = await authorizedFetch(path);
  const blob = await response.blob();
  const filename = filenameFromDisposition(
    response.headers.get('content-disposition'),
    fallbackName,
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

/** Obtiene un blob autenticado (para previsualizar PDFs o imágenes). */
export async function fetchFileBlob(
  path: string,
  fallbackName = 'documento',
): Promise<{ blob: Blob; filename: string }> {
  const response = await authorizedFetch(path);
  const filename = filenameFromDisposition(
    response.headers.get('content-disposition'),
    fallbackName,
  );
  return { blob: await response.blob(), filename };
}

/** Subida multipart sin fijar Content-Type (el navegador agrega el boundary). */
export async function uploadFile<T = unknown>(
  path: string,
  formData: FormData,
): Promise<T> {
  const response = await authorizedFetch(path, {
    method: 'POST',
    body: formData,
  });
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const apiClient = api; // compatibilidad con código anterior
