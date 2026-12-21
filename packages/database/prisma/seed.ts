import {
  ImagingModality,
  LabValueType,
  PermissionAction,
  PrismaClient,
  ProductCategory,
  Role,
  ServiceArea,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { seedAccounting } from './accounting-seed';

const prisma = new PrismaClient();

const isProduction = process.env.NODE_ENV === 'production';
const seedDemoData = !isProduction || (process.env.SEED_DEMO_DATA ?? 'false').trim() === 'true';
const env = (key: string, fallback = '') => (process.env[key] ?? fallback).trim();

if (isProduction) {
  const email = env('SUPER_ADMIN_EMAIL');
  const password = env('SUPER_ADMIN_PASSWORD');
  if (!email || !password) {
    throw new Error(
      'En producción configure SUPER_ADMIN_EMAIL y SUPER_ADMIN_PASSWORD antes de ejecutar el seed.',
    );
  }
  if (password.length < 8) {
    throw new Error('SUPER_ADMIN_PASSWORD debe tener al menos 8 caracteres.');
  }
}

const PERMISSIONS: {
  code: string;
  module: string;
  action: PermissionAction;
}[] = [
  // Operación clínica
  { code: 'patients:read', module: 'patients', action: PermissionAction.READ },
  {
    code: 'patients:write',
    module: 'patients',
    action: PermissionAction.WRITE,
  },
  {
    code: 'appointments:read',
    module: 'appointments',
    action: PermissionAction.READ,
  },
  {
    code: 'appointments:write',
    module: 'appointments',
    action: PermissionAction.WRITE,
  },
  {
    code: 'medical-records:read',
    module: 'medical-records',
    action: PermissionAction.READ,
  },
  {
    code: 'medical-records:write',
    module: 'medical-records',
    action: PermissionAction.WRITE,
  },
  {
    code: 'documents:read',
    module: 'documents',
    action: PermissionAction.READ,
  },
  {
    code: 'documents:write',
    module: 'documents',
    action: PermissionAction.WRITE,
  },
  { code: 'queue:read', module: 'queue', action: PermissionAction.READ },
  { code: 'queue:write', module: 'queue', action: PermissionAction.WRITE },

  // Catálogos
  {
    code: 'specialties:read',
    module: 'specialties',
    action: PermissionAction.READ,
  },
  {
    code: 'specialties:write',
    module: 'specialties',
    action: PermissionAction.WRITE,
  },
  { code: 'rooms:read', module: 'rooms', action: PermissionAction.READ },
  { code: 'rooms:write', module: 'rooms', action: PermissionAction.WRITE },
  { code: 'cie10:read', module: 'cie10', action: PermissionAction.READ },
  { code: 'cie10:write', module: 'cie10', action: PermissionAction.WRITE },
  { code: 'holidays:read', module: 'holidays', action: PermissionAction.READ },
  {
    code: 'holidays:write',
    module: 'holidays',
    action: PermissionAction.WRITE,
  },

  // Finanzas y caja
  { code: 'billing:read', module: 'billing', action: PermissionAction.READ },
  { code: 'billing:write', module: 'billing', action: PermissionAction.WRITE },
  {
    code: 'cash-sessions:read',
    module: 'cash-sessions',
    action: PermissionAction.READ,
  },
  {
    code: 'cash-sessions:write',
    module: 'cash-sessions',
    action: PermissionAction.WRITE,
  },
  {
    code: 'service-orders:read',
    module: 'service-orders',
    action: PermissionAction.READ,
  },
  {
    code: 'service-orders:write',
    module: 'service-orders',
    action: PermissionAction.WRITE,
  },
  {
    code: 'service-orders:void',
    module: 'service-orders',
    action: PermissionAction.DELETE,
  },
  { code: 'receipts:read', module: 'receipts', action: PermissionAction.READ },
  {
    code: 'receipts:write',
    module: 'receipts',
    action: PermissionAction.WRITE,
  },
  {
    code: 'receipts:void',
    module: 'receipts',
    action: PermissionAction.DELETE,
  },

  // Inventario y reportes
  {
    code: 'inventory:read',
    module: 'inventory',
    action: PermissionAction.READ,
  },
  {
    code: 'inventory:write',
    module: 'inventory',
    action: PermissionAction.WRITE,
  },
  { code: 'reports:read', module: 'reports', action: PermissionAction.READ },
  {
    code: 'reports:export',
    module: 'reports',
    action: PermissionAction.EXPORT,
  },

  // Administración
  { code: 'users:read', module: 'users', action: PermissionAction.READ },
  { code: 'users:write', module: 'users', action: PermissionAction.WRITE },
  { code: 'clinic:read', module: 'clinic', action: PermissionAction.READ },
  { code: 'clinic:write', module: 'clinic', action: PermissionAction.WRITE },
  {
    code: 'insurance:read',
    module: 'insurance',
    action: PermissionAction.READ,
  },
  {
    code: 'insurance:write',
    module: 'insurance',
    action: PermissionAction.WRITE,
  },
  { code: 'audit:read', module: 'audit', action: PermissionAction.READ },

  // Contabilidad (SDD-03)
  {
    code: 'accounting:read',
    module: 'accounting',
    action: PermissionAction.READ,
  },
  {
    code: 'accounting:write',
    module: 'accounting',
    action: PermissionAction.WRITE,
  },
  {
    code: 'accounting:close',
    module: 'accounting',
    action: PermissionAction.DELETE,
  },
  {
    code: 'accounting:export',
    module: 'accounting',
    action: PermissionAction.EXPORT,
  },

  // Laboratorio
  { code: 'laboratory:read', module: 'laboratory', action: PermissionAction.READ },
  {
    code: 'laboratory:request',
    module: 'laboratory',
    action: PermissionAction.WRITE,
  },
  {
    code: 'laboratory:collect',
    module: 'laboratory',
    action: PermissionAction.WRITE,
  },
  {
    code: 'laboratory:process',
    module: 'laboratory',
    action: PermissionAction.WRITE,
  },
  {
    code: 'laboratory:validate',
    module: 'laboratory',
    action: PermissionAction.WRITE,
  },
  {
    code: 'laboratory:manage',
    module: 'laboratory',
    action: PermissionAction.WRITE,
  },
  {
    code: 'laboratory:cancel',
    module: 'laboratory',
    action: PermissionAction.DELETE,
  },
  {
    code: 'laboratory:deliver',
    module: 'laboratory',
    action: PermissionAction.WRITE,
  },

  // Imagenología
  { code: 'imaging:read', module: 'imaging', action: PermissionAction.READ },
  {
    code: 'imaging:request',
    module: 'imaging',
    action: PermissionAction.WRITE,
  },
  {
    code: 'imaging:perform',
    module: 'imaging',
    action: PermissionAction.WRITE,
  },
  {
    code: 'imaging:report',
    module: 'imaging',
    action: PermissionAction.WRITE,
  },
  {
    code: 'imaging:validate',
    module: 'imaging',
    action: PermissionAction.WRITE,
  },
  {
    code: 'imaging:manage',
    module: 'imaging',
    action: PermissionAction.WRITE,
  },
  {
    code: 'imaging:cancel',
    module: 'imaging',
    action: PermissionAction.DELETE,
  },
  {
    code: 'imaging:deliver',
    module: 'imaging',
    action: PermissionAction.WRITE,
  },

  // Sitio web público
  {
    code: 'site-content:read',
    module: 'site-content',
    action: PermissionAction.READ,
  },
  {
    code: 'site-content:write',
    module: 'site-content',
    action: PermissionAction.WRITE,
  },

  // Buzón de contactos del sitio público
  {
    code: 'contacts:read',
    module: 'contacts',
    action: PermissionAction.READ,
  },
  {
    code: 'contacts:write',
    module: 'contacts',
    action: PermissionAction.WRITE,
  },
];

const ROLE_PERMISSIONS: Record<Role, string[]> = {
  SUPER_ADMIN: PERMISSIONS.map((p) => p.code),
  ADMIN: PERMISSIONS.map((p) => p.code),
  DOCTOR: [
    'patients:read',
    'appointments:read',
    'appointments:write',
    'medical-records:read',
    'medical-records:write',
    'documents:read',
    'billing:read',
    'reports:read',
    'cie10:read',
    'specialties:read',
    'rooms:read',
    'service-orders:read',
    'receipts:read',
    'laboratory:read',
    'laboratory:request',
    'imaging:read',
    'imaging:request',
  ],
  NURSE: [
    'patients:read',
    'patients:write',
    'appointments:read',
    'appointments:write',
    'medical-records:read',
    'medical-records:write',
    'documents:read',
    'documents:write',
    'queue:read',
    'queue:write',
    'inventory:read',
    'cie10:read',
    'specialties:read',
    'rooms:read',
    'service-orders:read',
    'laboratory:read',
    'imaging:read',
  ],
  RECEPTION: [
    'patients:read',
    'patients:write',
    'appointments:read',
    'appointments:write',
    'documents:read',
    'documents:write',
    'queue:read',
    'queue:write',
    'billing:read',
    'billing:write',
    'cash-sessions:read',
    'cash-sessions:write',
    'service-orders:read',
    'service-orders:write',
    'receipts:read',
    'receipts:write',
    'cie10:read',
    'specialties:read',
    'rooms:read',
    'clinic:read',
    'laboratory:read',
    'laboratory:request',
    'laboratory:deliver',
    'imaging:read',
    'imaging:request',
    'imaging:deliver',
    'contacts:read',
    'contacts:write',
  ],
  ACCOUNTING: [
    'billing:read',
    'billing:write',
    'cash-sessions:read',
    'cash-sessions:write',
    'service-orders:read',
    'service-orders:void',
    'receipts:read',
    'receipts:write',
    'receipts:void',
    'reports:read',
    'reports:export',
    'insurance:read',
    'accounting:read',
    'accounting:write',
    'accounting:close',
    'accounting:export',
    'clinic:read',
    'audit:read',
    'laboratory:read',
    'imaging:read',
  ],
  PHARMACY: [
    'inventory:read',
    'inventory:write',
    'medical-records:read',
    'patients:read',
    'documents:read',
    'service-orders:read',
    'service-orders:write',
    'receipts:read',
  ],
  LAB: [
    'medical-records:read',
    'medical-records:write',
    'patients:read',
    'documents:read',
    'reports:read',
    'service-orders:read',
    'receipts:read',
    'laboratory:read',
    'laboratory:collect',
    'laboratory:process',
    'laboratory:validate',
    'laboratory:cancel',
    'laboratory:deliver',
  ],
  IMAGING: [
    'medical-records:read',
    'patients:read',
    'documents:read',
    'reports:read',
    'service-orders:read',
    'receipts:read',
    'imaging:read',
    'imaging:perform',
    'imaging:report',
    'imaging:validate',
    'imaging:cancel',
    'imaging:deliver',
  ],
  PATIENT: [],
};

async function ensureUser(
  clinicId: string,
  data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    dni: string;
    phone: string;
    role: Role;
    title?: string;
    licenseNumber?: string;
    schedules?: {
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      slotMinutes?: number;
    }[];
  },
) {
  const passwordHash = await bcrypt.hash(data.password, 12);
  const hasProfile = !!(data.title || data.licenseNumber);

  const dniOwner = await prisma.user.findUnique({
    where: { dni: data.dni },
    select: { email: true },
  });
  if (dniOwner && dniOwner.email !== data.email) {
    throw new Error(
      `El DNI ${data.dni} ya está asignado a ${dniOwner.email}. ` +
        'Use una base de datos limpia o ejecute el seed con un DNI único (SUPER_ADMIN_DNI).',
    );
  }

  const user = await prisma.user.upsert({
    where: { email: data.email },
    update: {
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      role: data.role,
      // Mantiene las credenciales demo reproducibles en desarrollo.
      password: passwordHash,
    },
    create: {
      clinicId,
      email: data.email,
      password: passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      dni: data.dni,
      phone: data.phone,
      role: data.role,
      ...(hasProfile && {
        profile: {
          create: {
            title: data.title,
            licenseNumber: data.licenseNumber,
          },
        },
      }),
    },
  });

  // Perfil del doctor (upsert para que se actualice si cambió)
  if (hasProfile) {
    await prisma.userProfile.upsert({
      where: { userId: user.id },
      update: { title: data.title, licenseNumber: data.licenseNumber },
      create: {
        userId: user.id,
        title: data.title,
        licenseNumber: data.licenseNumber,
      },
    });
  }

  // Horarios (reemplazar siempre)
  if (data.schedules && data.schedules.length > 0) {
    await prisma.doctorSchedule.deleteMany({ where: { doctorId: user.id } });
    await prisma.doctorSchedule.createMany({
      data: data.schedules.map((s) => ({
        doctorId: user.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        slotMinutes: s.slotMinutes ?? 30,
      })),
    });
  }

  return user;
}

async function ensureDoctorSpecialty(doctorId: string, specialtyId: string) {
  const existing = await prisma.doctorSpecialty.findFirst({
    where: { doctorId, specialtyId },
  });
  if (!existing) {
    await prisma.doctorSpecialty.create({
      data: { doctorId, specialtyId },
    });
  }
}

async function main() {
  console.log('🌱 Iniciando seed...');

  // ─── Clínica ──────────────────────────────────────────
  const clinic = await prisma.clinic.upsert({
    where: { code: 'UNIOR-MAIN' },
    update: {},
    create: {
      name: 'Policonsultorio UNIOR',
      code: 'UNIOR-MAIN',
      address: 'Av. Principal #123',
      city: 'Santo Domingo',
      province: 'Distrito Nacional',
      phone: '809-555-0100',
      email: 'info@unior.local',
    },
  });
  console.log(`   🏥 Clínica: ${clinic.name} (${clinic.code})`);

  // ─── Permisos ──────────────────────────────────────────
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: {},
      create: perm,
    });
  }

  const allPermissions = await prisma.permission.findMany();
  const permissionMap = new Map(allPermissions.map((p) => [p.code, p.id]));

  for (const [role, codes] of Object.entries(ROLE_PERMISSIONS) as [Role, string[]][]) {
    for (const code of codes) {
      const permissionId = permissionMap.get(code);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { role_permissionId: { role, permissionId } },
        update: {},
        create: { role, permissionId },
      });
    }
  }
  console.log(
    `   🔐 ${PERMISSIONS.length} permisos, ${Object.keys(ROLE_PERMISSIONS).length} roles configurados`,
  );

  // Traumatología debe existir en toda sede, incluso en instalaciones nuevas.
  const trauma = await prisma.specialty.upsert({
    where: { clinicId_code: { clinicId: clinic.id, code: 'TRAUMA' } },
    update: {},
    create: {
      clinicId: clinic.id,
      code: 'TRAUMA',
      name: 'Traumatología',
      description:
        'Diagnóstico y tratamiento de lesiones del sistema musculoesquelético',
    },
    select: { id: true },
  });

  // ─── Datos demo: especialidades y consultorios ────────
  let medGen: { id: string } | null = null;
  if (seedDemoData) {
    const specialties = [
      {
        code: 'MED-GEN',
        name: 'Medicina General',
        description: 'Consulta de medicina general',
      },
      {
        code: 'PEDIA',
        name: 'Pediatría',
        description: 'Atención médica infantil',
      },
      {
        code: 'GINE',
        name: 'Ginecología',
        description: 'Salud integral de la mujer',
      },
      {
        code: 'CARDIO',
        name: 'Cardiología',
        description: 'Diagnóstico y tratamiento cardiovascular',
      },
      { code: 'DERMA', name: 'Dermatología', description: 'Salud de la piel' },
      {
        code: 'TRAUMA',
        name: 'Traumatología',
        description:
          'Diagnóstico y tratamiento de lesiones del sistema musculoesquelético',
      },
    ];

    for (const s of specialties) {
      await prisma.specialty.upsert({
        where: { clinicId_code: { clinicId: clinic.id, code: s.code } },
        update: {},
        create: { clinicId: clinic.id, ...s },
      });
    }
    medGen = await prisma.specialty.findUnique({
      where: { clinicId_code: { clinicId: clinic.id, code: 'MED-GEN' } },
      select: { id: true },
    });

    const rooms = [
      { code: 'C-01', name: 'Consultorio 1', floor: '1' },
      { code: 'C-02', name: 'Consultorio 2', floor: '1' },
      { code: 'C-03', name: 'Consultorio 3', floor: '2' },
      { code: 'C-04', name: 'Sala procedimientos', floor: '2' },
    ];

    for (const r of rooms) {
      await prisma.consultationRoom.upsert({
        where: { clinicId_code: { clinicId: clinic.id, code: r.code } },
        update: {},
        create: { clinicId: clinic.id, ...r },
      });
    }
  }

  // ─── Caja registradora ────────────────────────────────
  await prisma.cashRegister.upsert({
    where: { clinicId_code: { clinicId: clinic.id, code: 'CAJA-01' } },
    update: {},
    create: {
      clinicId: clinic.id,
      name: 'Caja Principal',
      code: 'CAJA-01',
    },
  });

  // ─── Datos demo: catálogo de servicios ────────────────
  if (seedDemoData) {
    const existingServices = await prisma.serviceCatalogItem.count({
      where: { clinicId: clinic.id },
    });
    if (existingServices === 0) {
      const services = [
        {
          code: 'CON-7K2M9Q',
          area: ServiceArea.CONSULTATION,
          name: 'Consulta Medicina General',
          price: 1500,
        },
        {
          code: 'CON-3F8T2N',
          area: ServiceArea.CONSULTATION,
          name: 'Consulta Pediatría',
          price: 1300,
        },
        {
          code: 'CON-9Q3R6W',
          area: ServiceArea.CONSULTATION,
          name: 'Consulta Ginecología',
          price: 1800,
        },
        {
          code: 'CON-4F7K2M',
          area: ServiceArea.CONSULTATION,
          name: 'Consulta Cardiología',
          price: 2500,
        },
        {
          code: 'LAB-9Q3T8N',
          area: ServiceArea.LABORATORY,
          name: 'Laboratorio básico',
          price: 2200,
        },
        {
          code: 'IMG-2B6R5W',
          area: ServiceArea.IMAGING,
          name: 'Electrocardiograma',
          price: 1800,
        },
        {
          code: 'PRO-7M4X9C',
          area: ServiceArea.PROCEDURE,
          name: 'Aplicación de inyectable',
          price: 350,
        },
        {
          code: 'PRO-3N8P2D',
          area: ServiceArea.PROCEDURE,
          name: 'Curación simple',
          price: 500,
        },
      ];
      for (const s of services) {
        await prisma.serviceCatalogItem.create({
          data: { clinicId: clinic.id, ...s },
        });
      }
    }
  }

  // ─── Datos demo: catálogo de laboratorio ──────────────
  if (seedDemoData) {
    const existingLabExams = await prisma.labExamType.count({
      where: { clinicId: clinic.id },
    });
    if (existingLabExams === 0) {
      const labExams = [
        {
          code: 'EXA-H7K2M9',
          serviceCode: 'LAB-H7K2M9',
          name: 'Hemograma completo',
          category: 'Hematología',
          sampleType: 'SANGRE_ENTERA',
          method: 'Automatizado',
          price: 80,
          turnaroundHours: 4,
          requiresMedicalOrder: false,
          analytes: [
            { code: 'WBC', name: 'Leucocitos', unit: '/uL', referenceMin: 4000, referenceMax: 11000 },
            { code: 'RBC', name: 'Eritrocitos', unit: 'mill/uL', referenceMin: 4, referenceMax: 6 },
            { code: 'HGB', name: 'Hemoglobina', unit: 'g/dL', referenceMin: 12, referenceMax: 17 },
            { code: 'HCT', name: 'Hematocrito', unit: '%', referenceMin: 36, referenceMax: 50 },
            { code: 'PLT', name: 'Plaquetas', unit: '/uL', referenceMin: 150000, referenceMax: 450000 },
          ],
        },
        {
          code: 'EXA-G4T8R2',
          serviceCode: 'LAB-G4T8R2',
          name: 'Glucosa en ayunas',
          category: 'Química sanguínea',
          sampleType: 'SUERO',
          method: 'Enzimático',
          price: 35,
          turnaroundHours: 2,
          requiresMedicalOrder: false,
          analytes: [
            { code: 'GLU', name: 'Glucosa', unit: 'mg/dL', referenceMin: 70, referenceMax: 110, criticalMin: 50, criticalMax: 250 },
          ],
        },
        {
          code: 'EXA-U8N3P5',
          serviceCode: 'LAB-U8N3P5',
          name: 'Urea',
          category: 'Química sanguínea',
          sampleType: 'SUERO',
          method: 'Enzimático',
          price: 35,
          turnaroundHours: 3,
          requiresMedicalOrder: false,
          analytes: [
            { code: 'UREA', name: 'Urea', unit: 'mg/dL', referenceMin: 15, referenceMax: 45 },
          ],
        },
        {
          code: 'EXA-C6R4M7',
          serviceCode: 'LAB-C6R4M7',
          name: 'Creatinina',
          category: 'Química sanguínea',
          sampleType: 'SUERO',
          method: 'Jaffé',
          price: 40,
          turnaroundHours: 3,
          requiresMedicalOrder: false,
          analytes: [
            { code: 'CREA', name: 'Creatinina', unit: 'mg/dL', referenceMin: 0.6, referenceMax: 1.2 },
          ],
        },
        {
          code: 'EXA-L9P2X6',
          serviceCode: 'LAB-L9P2X6',
          name: 'Perfil lipídico',
          category: 'Química sanguínea',
          sampleType: 'SUERO',
          method: 'Colorimétrico',
          price: 120,
          turnaroundHours: 6,
          requiresMedicalOrder: false,
          analytes: [
            { code: 'CHOL', name: 'Colesterol total', unit: 'mg/dL', referenceMax: 200 },
            { code: 'TRIG', name: 'Triglicéridos', unit: 'mg/dL', referenceMax: 150 },
            { code: 'HDL', name: 'HDL colesterol', unit: 'mg/dL', referenceMin: 40 },
            { code: 'LDL', name: 'LDL colesterol', unit: 'mg/dL', referenceMax: 130 },
          ],
        },
        {
          code: 'EXA-O3D7W2',
          serviceCode: 'LAB-O3D7W2',
          name: 'Examen general de orina',
          category: 'Uroanálisis',
          sampleType: 'ORINA',
          method: 'Tira reactiva / microscopía',
          price: 60,
          turnaroundHours: 4,
          requiresMedicalOrder: false,
          analytes: [
            { code: 'COLOR', name: 'Color', valueType: LabValueType.TEXT, referenceText: 'Amarillo claro' },
            { code: 'ASPECT', name: 'Aspecto', valueType: LabValueType.TEXT, referenceText: 'Límpido' },
            { code: 'DENS', name: 'Densidad', unit: 'g/mL', referenceMin: 1.005, referenceMax: 1.03 },
            { code: 'PH', name: 'pH', referenceMin: 4.5, referenceMax: 8 },
            {
              code: 'PROT',
              name: 'Proteínas',
              valueType: LabValueType.SELECT,
              options: ['Negativo', 'Trazas', 'Positivo'],
              referenceText: 'Negativo',
            },
          ],
        },
        {
          code: 'EXA-P7K5T3',
          serviceCode: 'LAB-P7K5T3',
          name: 'Prueba de embarazo (hCG)',
          category: 'Inmunología',
          sampleType: 'ORINA',
          method: 'Inmunocromatografía',
          price: 50,
          turnaroundHours: 1,
          requiresMedicalOrder: false,
          analytes: [
            {
              code: 'HCG',
              name: 'hCG en orina',
              valueType: LabValueType.SELECT,
              options: ['Positivo', 'Negativo'],
              referenceText: 'Negativo',
            },
          ],
        },
      ];

      for (const exam of labExams) {
        const serviceItem = await prisma.serviceCatalogItem.create({
          data: {
            clinicId: clinic.id,
            code: exam.serviceCode,
            area: ServiceArea.LABORATORY,
            name: exam.name,
            description: exam.category,
            price: exam.price,
            isActive: true,
          },
        });
        await prisma.labExamType.create({
          data: {
            clinicId: clinic.id,
            code: exam.code,
            name: exam.name,
            category: exam.category,
            sampleType: exam.sampleType,
            method: exam.method,
            price: exam.price,
            turnaroundHours: exam.turnaroundHours,
            requiresMedicalOrder: exam.requiresMedicalOrder,
            serviceCatalogItemId: serviceItem.id,
            analytes: {
              create: exam.analytes.map((analyte, index) => ({
                ...analyte,
                valueType: analyte.valueType ?? LabValueType.NUMBER,
                sortOrder: index,
              })),
            },
          },
        });
      }
    }
  }

  // ─── Datos demo: catálogo de imagenología ─────────────
  if (seedDemoData) {
    const existingImagingStudies = await prisma.imagingStudyType.count({
      where: { clinicId: clinic.id },
    });
    if (existingImagingStudies === 0) {
      const imagingStudies = [
        // Tomografía
        {
          code: 'EST-CT001',
          serviceCode: 'IMG-CT001',
          name: 'Tomografía de cráneo simple',
          modality: ImagingModality.CT,
          category: 'Tomografía',
          bodyPart: 'Cráneo',
          description: 'Estudio tomográfico de cráneo sin contraste.',
          preparationInstructions:
            'Retira objetos metálicos del cabello y accesorios. Informa si existe embarazo.',
          price: 450,
          durationMinutes: 15,
          turnaroundHours: 4,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-CT002',
          serviceCode: 'IMG-CT002',
          name: 'Tomografía de tórax simple',
          modality: ImagingModality.CT,
          category: 'Tomografía',
          bodyPart: 'Tórax',
          description: 'Estudio tomográfico de tórax sin contraste.',
          preparationInstructions:
            'Retira objetos metálicos de la zona. Informa si existe embarazo.',
          price: 520,
          durationMinutes: 15,
          turnaroundHours: 4,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-CT003',
          serviceCode: 'IMG-CT003',
          name: 'Tomografía de abdomen y pelvis simple',
          modality: ImagingModality.CT,
          category: 'Tomografía',
          bodyPart: 'Abdomen y pelvis',
          description: 'Estudio tomográfico de abdomen y pelvis sin contraste.',
          preparationInstructions:
            'Ayuno de 4 horas si el médico lo indica. Informa si existe embarazo.',
          price: 650,
          durationMinutes: 20,
          turnaroundHours: 6,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-CT004',
          serviceCode: 'IMG-CT004',
          name: 'Tomografía de abdomen y pelvis con contraste',
          modality: ImagingModality.CT,
          category: 'Tomografía',
          bodyPart: 'Abdomen y pelvis',
          description: 'Estudio tomográfico con administración de medio de contraste.',
          preparationInstructions:
            'Ayuno de 4 a 6 horas. Informa alergias, embarazo o problemas renales. Lleva creatinina reciente si la tienes.',
          price: 850,
          durationMinutes: 25,
          turnaroundHours: 6,
          requiresMedicalOrder: true,
          requiresContrast: true,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-CT005',
          serviceCode: 'IMG-CT005',
          name: 'Tomografía de columna lumbar simple',
          modality: ImagingModality.CT,
          category: 'Tomografía',
          bodyPart: 'Columna lumbar',
          description: 'Estudio tomográfico de columna lumbar sin contraste.',
          preparationInstructions:
            'Retira objetos metálicos. Informa si existe embarazo.',
          price: 520,
          durationMinutes: 15,
          turnaroundHours: 4,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        // Ecografía
        {
          code: 'EST-US001',
          serviceCode: 'IMG-US001',
          name: 'Ecografía abdominal',
          modality: ImagingModality.ULTRASOUND,
          category: 'Ecografía',
          bodyPart: 'Abdomen',
          description: 'Evaluación ecográfica de órganos abdominales.',
          preparationInstructions:
            'Ayuno de 6 a 8 horas. No fumar ni masticar chicle durante el ayuno.',
          price: 180,
          durationMinutes: 20,
          turnaroundHours: 1,
          requiresMedicalOrder: false,
          requiresContrast: false,
          requiresPregnancyCheck: false,
        },
        {
          code: 'EST-US002',
          serviceCode: 'IMG-US002',
          name: 'Ecografía obstétrica',
          modality: ImagingModality.ULTRASOUND,
          category: 'Ecografía',
          bodyPart: 'Pelvis / obstetricia',
          description: 'Evaluación ecográfica del embarazo y seguimiento gestacional.',
          preparationInstructions:
            'Acude con vejiga moderadamente llena si el médico lo indica. Lleva controles previos.',
          price: 200,
          durationMinutes: 25,
          turnaroundHours: 1,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: false,
        },
        {
          code: 'EST-US003',
          serviceCode: 'IMG-US003',
          name: 'Ecografía transvaginal',
          modality: ImagingModality.ULTRASOUND,
          category: 'Ecografía',
          bodyPart: 'Pelvis',
          description: 'Evaluación ecográfica ginecológica por vía transvaginal.',
          preparationInstructions: 'Acude con vejiga vacía.',
          price: 200,
          durationMinutes: 20,
          turnaroundHours: 1,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: false,
        },
        {
          code: 'EST-US004',
          serviceCode: 'IMG-US004',
          name: 'Ecografía renal y de vías urinarias',
          modality: ImagingModality.ULTRASOUND,
          category: 'Ecografía',
          bodyPart: 'Riñones y vías urinarias',
          description: 'Evaluación ecográfica de riñones, uréteres y vejiga.',
          preparationInstructions:
            'Buena hidratación. Acude con vejiga llena si el médico lo indica.',
          price: 200,
          durationMinutes: 20,
          turnaroundHours: 1,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: false,
        },
        {
          code: 'EST-US005',
          serviceCode: 'IMG-US005',
          name: 'Ecografía de tiroides',
          modality: ImagingModality.ULTRASOUND,
          category: 'Ecografía',
          bodyPart: 'Cuello / tiroides',
          description: 'Evaluación ecográfica de la glándula tiroides y cuello.',
          preparationInstructions: 'No requiere preparación especial.',
          price: 180,
          durationMinutes: 15,
          turnaroundHours: 1,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: false,
        },
        {
          code: 'EST-US006',
          serviceCode: 'IMG-US006',
          name: 'Ecografía Doppler vascular',
          modality: ImagingModality.ULTRASOUND,
          category: 'Ecografía',
          bodyPart: 'Vascular',
          description: 'Estudio Doppler para evaluación del flujo vascular.',
          preparationInstructions: 'No requiere ayuno salvo indicación médica.',
          price: 280,
          durationMinutes: 30,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: false,
        },
        // Rayos X
        {
          code: 'EST-XR001',
          serviceCode: 'IMG-XR001',
          name: 'Radiografía de tórax PA',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Tórax',
          description: 'Radiografía de tórax en proyección posteroanterior.',
          preparationInstructions:
            'Retira objetos metálicos y joyas. Informa si existe embarazo.',
          price: 90,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-XR002',
          serviceCode: 'IMG-XR002',
          name: 'Radiografía de columna cervical',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Columna cervical',
          description: 'Radiografía de columna cervical en proyecciones indicadas.',
          preparationInstructions:
            'Retira objetos metálicos y joyas. Informa si existe embarazo.',
          price: 110,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-XR003',
          serviceCode: 'IMG-XR003',
          name: 'Radiografía de columna lumbar',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Columna lumbar',
          description: 'Radiografía de columna lumbar en proyecciones indicadas.',
          preparationInstructions:
            'Retira objetos metálicos y joyas. Informa si existe embarazo.',
          price: 110,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-XR004',
          serviceCode: 'IMG-XR004',
          name: 'Radiografía de rodilla',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Rodilla',
          description: 'Radiografía de rodilla en proyecciones indicadas.',
          preparationInstructions:
            'Retira objetos metálicos de la zona. Informa si existe embarazo.',
          price: 100,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-XR005',
          serviceCode: 'IMG-XR005',
          name: 'Radiografía de hombro',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Hombro',
          description: 'Radiografía de hombro en proyecciones indicadas.',
          preparationInstructions:
            'Retira objetos metálicos de la zona. Informa si existe embarazo.',
          price: 100,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-XR006',
          serviceCode: 'IMG-XR006',
          name: 'Radiografía de abdomen simple',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Abdomen',
          description: 'Radiografía simple de abdomen en proyección indicada.',
          preparationInstructions:
            'Retira objetos metálicos y joyas. Informa si existe embarazo.',
          price: 110,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
        {
          code: 'EST-XR007',
          serviceCode: 'IMG-XR007',
          name: 'Radiografía de senos paranasales',
          modality: ImagingModality.X_RAY,
          category: 'Rayos X',
          bodyPart: 'Cara / senos paranasales',
          description: 'Radiografía de senos paranasales en proyecciones indicadas.',
          preparationInstructions:
            'Retira objetos metálicos de la cabeza. Informa si existe embarazo.',
          price: 110,
          durationMinutes: 10,
          turnaroundHours: 2,
          requiresMedicalOrder: true,
          requiresContrast: false,
          requiresPregnancyCheck: true,
        },
      ];

      for (const study of imagingStudies) {
        const serviceItem = await prisma.serviceCatalogItem.create({
          data: {
            clinicId: clinic.id,
            code: study.serviceCode,
            area: ServiceArea.IMAGING,
            name: study.name,
            description: study.category,
            price: study.price,
            isActive: true,
          },
        });
        await prisma.imagingStudyType.create({
          data: {
            clinicId: clinic.id,
            code: study.code,
            name: study.name,
            modality: study.modality,
            category: study.category,
            bodyPart: study.bodyPart,
            description: study.description,
            preparationInstructions: study.preparationInstructions,
            durationMinutes: study.durationMinutes,
            turnaroundHours: study.turnaroundHours,
            requiresMedicalOrder: study.requiresMedicalOrder,
            requiresContrast: study.requiresContrast,
            requiresPregnancyCheck: study.requiresPregnancyCheck,
            price: study.price,
            isActive: true,
            serviceCatalogItemId: serviceItem.id,
          },
        });
      }
    }
  }

  // ─── Datos demo: sitio web público ────────────────────
  if (seedDemoData) {
    const newsCount = await prisma.newsArticle.count({
      where: { clinicId: clinic.id },
    });
    if (newsCount === 0) {
      await prisma.newsArticle.createMany({
        data: [
          {
            clinicId: clinic.id,
            slug: 'nuevo-servicio-de-tomografia',
            title: 'Nuevo servicio de tomografía en el Policonsultorio UNIOR',
            excerpt:
              'Incorporamos tecnología de tomografía computarizada para estudios con y sin contraste.',
            content:
              'El Policonsultorio UNIOR incorpora un servicio de **tomografía computarizada** para apoyar el diagnóstico oportuno de nuestros pacientes.\n\n## Estudios disponibles\n\n- Abdomen y pelvis\n- Cerebro y base de cráneo\n- Columna y cuello\n- Tórax\n- Estudios con y sin contraste\n\nPara solicitar una cita puedes escribirnos por WhatsApp o comunicarte con recepción.',
            category: 'Servicios',
            published: true,
            publishedAt: new Date('2026-11-20T14:00:00.000Z'),
            featured: true,
            seoTitle: 'Nuevo servicio de tomografía | Policonsultorio UNIOR',
            seoDescription:
              'Estudios de tomografía computarizada con y sin contraste en el Policonsultorio UNIOR.',
          },
          {
            clinicId: clinic.id,
            slug: 'recomendaciones-para-tu-analisis-de-laboratorio',
            title: 'Recomendaciones para tu análisis de laboratorio',
            excerpt:
              'Pequeños hábitos antes de tu examen pueden mejorar la calidad de los resultados.',
            content:
              'Antes de realizar un análisis de laboratorio, ten en cuenta estas recomendaciones generales:\n\n1. Confirma si tu examen requiere ayuno.\n2. Mantén una buena hidratación salvo indicación médica.\n3. Informa los medicamentos que estás tomando.\n4. Lleva tu documento de identidad y tu orden médica si corresponde.\n\nNuestro equipo de laboratorio está disponible para orientarte.',
            category: 'Salud',
            published: true,
            publishedAt: new Date('2026-12-02T13:30:00.000Z'),
            featured: false,
          },
          {
            clinicId: clinic.id,
            slug: 'atencion-en-nuestras-especialidades',
            title: 'Atención integral en nuestras especialidades médicas',
            excerpt:
              'Pediatría, ginecología, medicina interna, medicina general y traumatología.',
            content:
              'Contamos con profesionales comprometidos con la salud de toda la familia.\n\n## Especialidades\n\n- Pediatría\n- Ginecología y obstetricia\n- Medicina interna\n- Medicina general y preventiva\n- Traumatología\n- Cardiología y dermatología\n\nAgenda tu cita en línea desde nuestro sitio web.',
            category: 'Institucional',
            published: true,
            publishedAt: new Date('2026-12-10T15:00:00.000Z'),
            featured: false,
          },
        ],
      });
    }

    const promotionCount = await prisma.promotion.count({
      where: { clinicId: clinic.id },
    });
    if (promotionCount === 0) {
      const now = new Date();
      const start = new Date(now);
      start.setDate(start.getDate() - 3);
      const end = new Date(now);
      end.setDate(end.getDate() + 30);
      await prisma.promotion.createMany({
        data: [
          {
            clinicId: clinic.id,
            slug: 'chequeo-preventivo',
            title: 'Chequeo preventivo integral',
            shortDescription:
              'Evaluación médica general con control de signos vitales y orientación preventiva.',
            fullDescription:
              'Incluye consulta de medicina general, evaluación de signos vitales y recomendaciones para un plan de prevención personalizado.',
            discountPercentage: 15,
            validityNotes: 'Vigente hasta agotar cupos del mes.',
            startDate: start,
            endDate: end,
            isActive: true,
            isFeatured: true,
          },
          {
            clinicId: clinic.id,
            slug: 'control-de-nino-sano',
            title: 'Control de niño sano',
            shortDescription:
              'Seguimiento pediátrico del crecimiento y desarrollo con descuento especial.',
            fullDescription:
              'Acompañamiento pediátrico para el control del crecimiento, desarrollo y esquema de vacunación.',
            discountPercentage: 10,
            validityNotes: 'Aplica para primeros controles del mes.',
            startDate: start,
            endDate: end,
            isActive: true,
            isFeatured: false,
          },
        ],
      });
    }
  }

  // ─── Códigos CIE-10 ───────────────────────────────────
  const cie10Samples = [
    {
      code: 'J06.9',
      description: 'Infección aguda de vías respiratorias superiores, no especificada',
      category: 'Respiratorio',
    },
    {
      code: 'I10',
      description: 'Hipertensión esencial (primaria)',
      category: 'Cardiovascular',
    },
    {
      code: 'E11.9',
      description: 'Diabetes mellitus tipo 2 sin complicaciones',
      category: 'Endocrino',
    },
    {
      code: 'M54.5',
      description: 'Lumbago no especificado',
      category: 'Musculoesquelético',
    },
    {
      code: 'K21.0',
      description: 'Enfermedad por reflujo gastroesofágico con esofagitis',
      category: 'Digestivo',
    },
    { code: 'R51', description: 'Cefalea', category: 'Neurológico' },
    {
      code: 'N39.0',
      description: 'Infección de vías urinarias',
      category: 'Genitourinario',
    },
    {
      code: 'L20.9',
      description: 'Dermatitis atópica, no especificada',
      category: 'Dermatología',
    },
    {
      code: 'F41.1',
      description: 'Trastorno de ansiedad generalizada',
      category: 'Mental',
    },
    {
      code: 'Z00.0',
      description: 'Examen médico general',
      category: 'Preventivo',
    },
  ];
  for (const cie of cie10Samples) {
    await prisma.cie10Code.upsert({
      where: { code: cie.code },
      update: {},
      create: cie,
    });
  }

  // ─── Usuarios base ─────────────────────────────────────
  const fullWeek = [
    { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 1, startTime: '14:00', endTime: '18:00' },
    { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 3, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 4, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 5, startTime: '08:00', endTime: '12:00' },
  ];

  if (isProduction) {
    // Producción: solo el administrador definido por variables de entorno.
    await ensureUser(clinic.id, {
      email: env('SUPER_ADMIN_EMAIL'),
      password: env('SUPER_ADMIN_PASSWORD'),
      firstName: env('SUPER_ADMIN_FIRST_NAME', 'Administrador'),
      lastName: env('SUPER_ADMIN_LAST_NAME', 'General'),
      dni: env('SUPER_ADMIN_DNI', '00000000001'),
      phone: env('SUPER_ADMIN_PHONE', '000-000-0000'),
      role: Role.SUPER_ADMIN,
      title: env('SUPER_ADMIN_TITLE', 'Administrador del Sistema'),
    });
    console.log('   Usuarios demo omitidos (NODE_ENV=production).');
  } else {
    await ensureUser(clinic.id, {
      email: 'admin@unior.local',
      password: 'Admin123!',
      firstName: 'Administrador',
      lastName: 'UNIOR',
      dni: '00000000001',
      phone: '809-555-0101',
      role: Role.SUPER_ADMIN,
      title: 'Administrador del Sistema',
    });

    const doctor = await ensureUser(clinic.id, {
      email: 'doctor@unior.local',
      password: 'Doctor123!',
      firstName: 'Juan',
      lastName: 'Pérez',
      dni: '00000000002',
      phone: '809-555-0102',
      role: Role.DOCTOR,
      title: 'Médico General',
      licenseNumber: 'MED-12345',
      schedules: fullWeek,
    });
    if (medGen) await ensureDoctorSpecialty(doctor.id, medGen.id);

    const traumaDoctor = await ensureUser(clinic.id, {
      email: 'traumatologia@unior.local',
      password: 'Doctor123!',
      firstName: 'Carlos',
      lastName: 'Mendoza',
      dni: '00000000009',
      phone: '809-555-0109',
      role: Role.DOCTOR,
      title: 'Traumatólogo',
      licenseNumber: 'MED-54321',
      schedules: fullWeek,
    });
    await ensureDoctorSpecialty(traumaDoctor.id, trauma.id);

    await ensureUser(clinic.id, {
      email: 'admin2@unior.local',
      password: 'Admin123!',
      firstName: 'María',
      lastName: 'García',
      dni: '00000000003',
      phone: '809-555-0103',
      role: Role.ADMIN,
      title: 'Administradora Clínica',
    });

    await ensureUser(clinic.id, {
      email: 'recepcion@unior.local',
      password: 'Recep123!',
      firstName: 'Ana',
      lastName: 'Rodríguez',
      dni: '00000000004',
      phone: '809-555-0104',
      role: Role.RECEPTION,
    });

    await ensureUser(clinic.id, {
      email: 'enfermera@unior.local',
      password: 'Enferm123!',
      firstName: 'Lucía',
      lastName: 'Martínez',
      dni: '00000000005',
      phone: '809-555-0105',
      role: Role.NURSE,
      title: 'Enfermera',
      licenseNumber: 'ENF-54321',
      schedules: fullWeek,
    });

    await ensureUser(clinic.id, {
      email: 'contable@unior.local',
      password: 'Conta123!',
      firstName: 'Roberto',
      lastName: 'Hernández',
      dni: '00000000006',
      phone: '809-555-0106',
      role: Role.ACCOUNTING,
    });

    await ensureUser(clinic.id, {
      email: 'farmacia@unior.local',
      password: 'Farma123!',
      firstName: 'Patricia',
      lastName: 'Sánchez',
      dni: '00000000007',
      phone: '809-555-0107',
      role: Role.PHARMACY,
    });

    await ensureUser(clinic.id, {
      email: 'lab@unior.local',
      password: 'Lab123!',
      firstName: 'Miguel',
      lastName: 'Ramírez',
      dni: '00000000008',
      phone: '809-555-0108',
      role: Role.LAB,
      title: 'Bioanalista',
      licenseNumber: 'LAB-99887',
    });

    await ensureUser(clinic.id, {
      email: 'imagenologia@unior.local',
      password: 'Imagen123!',
      firstName: 'Elena',
      lastName: 'Torres',
      dni: '00000000010',
      phone: '809-555-0109',
      role: Role.IMAGING,
      title: 'Tecnóloga médica en imagenología',
      licenseNumber: 'IMG-77441',
    });
  }

  // ─── Datos demo: aseguradora, proveedor, productos, feriados ─────────
  if (seedDemoData) {
    // ─── Aseguradora de ejemplo ───────────────────────────
    await prisma.insuranceProvider.upsert({
      where: { clinicId_code: { clinicId: clinic.id, code: 'ARS-001' } },
      update: {},
      create: {
        clinicId: clinic.id,
        name: 'ARS Universal',
        code: 'ARS-001',
        phone: '809-555-0200',
        email: 'contacto@arsuniversal.example',
        agreements: {
          create: [
            {
              name: 'Plan Básico',
              coveragePercent: 80,
              copayAmount: 200,
              validFrom: new Date('2026-01-01'),
            },
            {
              name: 'Plan Premium',
              coveragePercent: 95,
              copayAmount: 100,
              validFrom: new Date('2026-01-01'),
            },
          ],
        },
      },
    });

    await prisma.insuranceProvider.upsert({
      where: { clinicId_code: { clinicId: clinic.id, code: 'SEG-002' } },
      update: {},
      create: {
        clinicId: clinic.id,
        name: 'Seguros Horizonte',
        code: 'SEG-002',
        phone: '809-555-0201',
      },
    });

    // ─── Proveedor de inventario ──────────────────────────
    await prisma.supplier.upsert({
      where: { clinicId_code: { clinicId: clinic.id, code: 'PROV-001' } },
      update: {},
      create: {
        clinicId: clinic.id,
        code: 'PROV-001',
        name: 'Distribuidora FarmaDominicana',
        phone: '809-555-0300',
        email: 'ventas@farmadom.example',
      },
    });

    // ─── Productos de inventario ──────────────────────────
    const products: Array<{
      code: string;
      name: string;
      category: ProductCategory;
      salePrice: number;
      purchasePrice: number;
      minStock: number;
      stock: number;
      unit: string;
    }> = [
      {
        code: 'PARA-500',
        name: 'Paracetamol 500mg',
        category: ProductCategory.MEDICATION_GENERIC,
        salePrice: 50,
        purchasePrice: 25,
        minStock: 50,
        stock: 200,
        unit: 'tabletas',
      },
      {
        code: 'IBU-400',
        name: 'Ibuprofeno 400mg',
        category: ProductCategory.MEDICATION_GENERIC,
        salePrice: 80,
        purchasePrice: 40,
        minStock: 30,
        stock: 150,
        unit: 'tabletas',
      },
      {
        code: 'AMOX-500',
        name: 'Amoxicilina 500mg',
        category: ProductCategory.MEDICATION_BRAND,
        salePrice: 250,
        purchasePrice: 150,
        minStock: 20,
        stock: 80,
        unit: 'cápsulas',
      },
      {
        code: 'GUANTE-M',
        name: 'Guantes látex M (caja 100)',
        category: ProductCategory.MEDICAL_SUPPLY,
        salePrice: 600,
        purchasePrice: 350,
        minStock: 10,
        stock: 50,
        unit: 'caja',
      },
      {
        code: 'MASCARILLA',
        name: 'Mascarilla quirúrgica (caja 50)',
        category: ProductCategory.MEDICAL_SUPPLY,
        salePrice: 250,
        purchasePrice: 130,
        minStock: 20,
        stock: 8,
        unit: 'caja',
      },
    ];
    for (const p of products) {
      await prisma.product.upsert({
        where: { clinicId_code: { clinicId: clinic.id, code: p.code } },
        update: {},
        create: { clinicId: clinic.id, ...p },
      });
    }

    // ─── Feriados RD 2026 ─────────────────────────────────
    const holidays = [
      { code: '2026-01-01', name: 'Año Nuevo', date: '2026-01-01' },
      { code: '2026-01-21', name: 'Día de la Altagracia', date: '2026-01-21' },
      { code: '2026-01-26', name: 'Día de Duarte', date: '2026-01-26' },
      {
        code: '2026-02-27',
        name: 'Día de la Independencia',
        date: '2026-02-27',
      },
      { code: '2026-04-03', name: 'Viernes Santo', date: '2026-04-03' },
      { code: '2026-05-01', name: 'Día del Trabajo', date: '2026-05-01' },
      {
        code: '2026-08-16',
        name: 'Día de la Restauración',
        date: '2026-08-16',
      },
      { code: '2026-09-24', name: 'Día de las Mercedes', date: '2026-09-24' },
      {
        code: '2026-11-06',
        name: 'Día de la Constitución',
        date: '2026-11-06',
      },
      { code: '2026-12-25', name: 'Navidad', date: '2026-12-25' },
    ];
    for (const h of holidays) {
      await prisma.holiday.upsert({
        where: { id: `holiday-${h.code}` },
        update: {},
        create: {
          id: `holiday-${h.code}`,
          name: h.name,
          date: new Date(h.date),
          isRecurring: false,
        },
      });
    }
  }

  const accounting = await seedAccounting(prisma, clinic.id);
  console.log(
    `   Contabilidad: ${accounting.accounts} cuentas, ${accounting.costCenters} centros de costo, ${accounting.fiscalYear} con ${accounting.periods} periodos, ${accounting.mappings} mapeos`,
  );

  console.log('');
  console.log('✅ Seed completado');
  console.log('');
  if (!isProduction) {
    console.log('   👤 Super Admin:       admin@unior.local / Admin123!');
    console.log('   👤 Administrador:     admin2@unior.local / Admin123!');
    console.log('   🩺 Doctor:            doctor@unior.local / Doctor123!');
    console.log('   💉 Enfermera:         enfermera@unior.local / Enferm123!');
    console.log('   📞 Recepción:         recepcion@unior.local / Recep123!');
    console.log('   💰 Contable:          contable@unior.local / Conta123!');
    console.log('   💊 Farmacia:          farmacia@unior.local / Farma123!');
    console.log('   🧪 Laboratorio:       lab@unior.local / Lab123!');
    console.log('   🩻 Imagenología:      imagenologia@unior.local / Imagen123!');
  } else {
    console.log('   👤 Super Admin creado desde variables SUPER_ADMIN_*');
  }
}

main()
  .catch((e) => {
    console.error('');
    console.error('❌ Error en seed:');
    console.error(e instanceof Error ? (e.stack ?? e.message) : e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
