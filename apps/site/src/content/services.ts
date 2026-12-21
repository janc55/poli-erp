export type ServiceCategory = 'specialty' | 'diagnostic';

export interface ServiceContent {
  slug: string;
  name: string;
  category: ServiceCategory;
  specialtyCode?: string;
  icon:
    | 'pediatrics'
    | 'gynecology'
    | 'internal'
    | 'preventive'
    | 'cardiology'
    | 'dermatology'
    | 'trauma'
    | 'lab'
    | 'ultrasound'
    | 'tomography'
    | 'xray';
  summary: string;
  description: string;
  includes: string[];
  studies?: string[];
  preparation?: string[];
}

export const services: ServiceContent[] = [
  {
    slug: 'pediatria',
    name: 'Pediatría',
    category: 'specialty',
    specialtyCode: 'PEDIA',
    icon: 'pediatrics',
    summary: 'Cuidado médico especializado para niños y adolescentes.',
    description:
      'Acompañamos el crecimiento y desarrollo de tus hijos con atención pediátrica cercana, evaluación clínica integral y orientación para las familias.',
    includes: [
      'Consultas pediátricas especializadas',
      'Seguimiento del crecimiento y desarrollo',
      'Control del niño sano',
      'Orientación en esquemas de vacunación',
    ],
    preparation: [
      'Lleva la libreta de salud o carnet de vacunas si la tienes.',
      'Trae los estudios o recetas previas relacionadas con la consulta.',
    ],
  },
  {
    slug: 'ginecologia-obstetricia',
    name: 'Ginecología y obstetricia',
    category: 'specialty',
    specialtyCode: 'GINE',
    icon: 'gynecology',
    summary: 'Salud integral de la mujer y acompañamiento durante el embarazo.',
    description:
      'Atención ginecológica y obstétrica para la prevención, el control prenatal y el cuidado de la salud reproductiva en cada etapa.',
    includes: [
      'Control prenatal',
      'Planificación familiar',
      'Citología y control ginecológico',
      'Salud reproductiva',
    ],
    preparation: [
      'Si tienes controles prenatales previos, lleva tu carnet y ecografías.',
    ],
  },
  {
    slug: 'medicina-interna',
    name: 'Medicina interna',
    category: 'specialty',
    specialtyCode: 'MED-INT',
    icon: 'internal',
    summary: 'Diagnóstico y tratamiento integral de enfermedades en adultos.',
    description:
      'Evaluación médica integral para adultos, con orientación diagnóstica, tratamiento y seguimiento de enfermedades agudas y crónicas.',
    includes: [
      'Evaluación clínica integral',
      'Diagnóstico y tratamiento',
      'Seguimiento de enfermedades crónicas',
      'Orientación médica especializada',
    ],
    preparation: [
      'Lleva una lista de medicamentos que tomas actualmente.',
      'Trae resultados de laboratorio o estudios recientes si los tienes.',
    ],
  },
  {
    slug: 'medicina-preventiva',
    name: 'Medicina preventiva y general',
    category: 'specialty',
    specialtyCode: 'MED-GEN',
    icon: 'preventive',
    summary: 'Atención médica general y orientación para toda la familia.',
    description:
      'Consulta médica general enfocada en la prevención, el cuidado integral y la orientación para mantener una buena salud.',
    includes: [
      'Consulta médica general',
      'Evaluación preventiva y orientación',
      'Control de signos vitales',
      'Seguimiento y referencia oportuna',
    ],
    preparation: [
      'Si tu consulta requiere ayuno, confírmalo al momento de reservar.',
      'Lleva tus estudios previos y documentos de identidad.',
    ],
  },
  {
    slug: 'cardiologia',
    name: 'Cardiología',
    category: 'specialty',
    specialtyCode: 'CARDIO',
    icon: 'cardiology',
    summary: 'Diagnóstico y tratamiento cardiovascular.',
    description:
      'Evaluación especializada del corazón y del sistema cardiovascular con orientación diagnóstica y seguimiento médico.',
    includes: [
      'Consulta cardiológica',
      'Evaluación de factores de riesgo cardiovascular',
      'Seguimiento de tratamientos',
      'Derivación a estudios complementarios',
    ],
    preparation: [
      'Lleva estudios cardiológicos previos como electrocardiogramas.',
      'Lleva tus medicamentos actuales o una lista de ellos.',
    ],
  },
  {
    slug: 'dermatologia',
    name: 'Dermatología',
    category: 'specialty',
    specialtyCode: 'DERMA',
    icon: 'dermatology',
    summary: 'Cuidado y tratamiento de la salud de la piel.',
    description:
      'Atención dermatológica para evaluar lesiones, molestias y condiciones que afectan la piel, con orientación diagnóstica y tratamiento.',
    includes: [
      'Consulta dermatológica',
      'Evaluación de lesiones cutáneas',
      'Orientación y tratamiento',
      'Seguimiento de evolución',
    ],
    preparation: [
      'Presenta las lesiones y evita cubrirlas antes de la evaluación.',
      'Lleva cremas o medicamentos que estés usando.',
    ],
  },
  {
    slug: 'traumatologia',
    name: 'Traumatología',
    category: 'specialty',
    specialtyCode: 'TRAUMA',
    icon: 'trauma',
    summary: 'Diagnóstico y tratamiento de lesiones del sistema musculoesquelético.',
    description:
      'Evaluación y tratamiento de lesiones musculares, articulares y óseas, con orientación para la recuperación y seguimiento.',
    includes: [
      'Consulta traumatológica',
      'Evaluación de esguinces y lesiones musculares',
      'Valoración de fracturas y traumatismos',
      'Orientación en rehabilitación y cuidados',
    ],
    preparation: [
      'Lleva radiografías o estudios previos relacionados con la lesión.',
    ],
  },
  {
    slug: 'laboratorio-clinico',
    name: 'Laboratorio clínico',
    category: 'diagnostic',
    icon: 'lab',
    summary: 'Estudios de laboratorio para apoyo diagnóstico y seguimiento.',
    description:
      'Realizamos análisis clínicos con procesos organizados de recepción de muestras, procesamiento y validación de resultados.',
    includes: [
      'Atención para pacientes con orden médica',
      'Recepción organizada de muestras',
      'Procesamiento y validación de resultados',
      'Entrega de informes',
    ],
    studies: [
      'Hematología',
      'Química sanguínea',
      'Uroanálisis',
      'Diagnóstico de embarazo',
      'Coprología',
      'Inmunología',
      'Función endocrina',
    ],
    preparation: [
      'Confirma si tu examen requiere ayuno.',
      'Para exámenes sin orden médica, consulta disponibles previamente.',
      'Lleva tu documento de identidad y tu orden médica si corresponde.',
    ],
  },
  {
    slug: 'ecografia',
    name: 'Ecografía',
    category: 'diagnostic',
    icon: 'ultrasound',
    summary: 'Estudios ecográficos con equipos y profesionales capacitados.',
    description:
      'Apoyo diagnóstico mediante ultrasonido para el estudio de diferentes regiones del cuerpo y el seguimiento gestacional.',
    includes: [
      'Estudios abdominales y renales',
      'Ecografía obstétrica',
      'Ecografía transvaginal',
      'Estudios Doppler y de partes blandas',
    ],
    studies: [
      'Abdomen',
      'Renal',
      'Obstétrica',
      'Vesicoprostrática',
      'Partes blandas',
      'Transvaginal',
      'Doppler',
    ],
    preparation: [
      'Algunos estudios requieren ayuno o vejiga llena.',
      'Consulta las indicaciones al momento de reservar tu estudio.',
    ],
  },
  {
    slug: 'tomografia',
    name: 'Tomografía',
    category: 'diagnostic',
    icon: 'tomography',
    summary: 'Estudios de tomografía computarizada con y sin contraste.',
    description:
      'Servicio de tomografía para apoyo diagnóstico en diferentes regiones del cuerpo, con protocolos según indicación médica.',
    includes: [
      'Estudios simples y con contraste',
      'Estudios de cerebro, columna, tórax y abdomen',
      'Evaluación médica previa cuando se requiere contraste',
      'Entrega de informes',
    ],
    studies: [
      'Abdomen',
      'Pelvis',
      'Cerebro',
      'Cara y base de cráneo',
      'Columna',
      'Cuello',
      'Tórax',
    ],
    preparation: [
      'No ingieras alimentos ni líquidos sin confirmar las indicaciones del estudio.',
      'Informa si tienes alergias, embarazo o problemas renales.',
      'Lleva tu orden médica y estudios previos.',
    ],
  },
  {
    slug: 'rayos-x',
    name: 'Rayos X',
    category: 'diagnostic',
    icon: 'xray',
    summary: 'Radiografías para evaluación ósea y de diferentes regiones.',
    description:
      'Servicio de radiología convencional para el estudio de estructuras óseas y regiones del cuerpo indicadas por el médico tratante.',
    includes: [
      'Radiología ósea',
      'Estudios de columna y extremidades',
      'Estudios de tórax y abdomen',
      'Entrega de resultados',
    ],
    studies: [
      'Abdomen',
      'Columna',
      'Cráneo y cara',
      'Extremidades superiores',
      'Extremidades inferiores',
      'Tórax',
    ],
    preparation: [
      'Lleva tu orden médica o indicación del estudio.',
      'Informa si estás embarazada o existe posibilidad de embarazo.',
    ],
  },
];

export function getServiceBySlug(slug: string) {
  return services.find((service) => service.slug === slug);
}

export function getServiceBySpecialtyCode(code?: string | null) {
  if (!code) return undefined;
  return services.find((service) => service.specialtyCode === code);
}

export const faqs = [
  {
    question: '¿Cómo puedo agendar una cita?',
    answer:
      'Puedes enviar tu solicitud en línea desde la página de citas, eligiendo especialidad, médico, fecha y horario disponible. El personal de recepción revisa y confirma la cita por correo o WhatsApp. También puedes escribirnos por WhatsApp o llamarnos durante el horario de atención.',
  },
  {
    question: '¿Qué necesito llevar el día de mi cita?',
    answer:
      'Lleva tu documento de identidad, tus estudios o recetas anteriores y la lista de medicamentos que tomas. Si reservaste en línea, guarda los datos de tu cita.',
  },
  {
    question: '¿Cuál es el horario de atención?',
    answer:
      'La atención es de lunes a viernes de 8:00 a 19:00. La disponibilidad de cada especialidad depende de los horarios de los médicos.',
  },
  {
    question: '¿Dónde se encuentra el Policonsultorio UNIOR?',
    answer:
      'Estamos en la Calle Potosí entre Bolívar y Sucre. Puedes comunicarte al 252-71110 o al WhatsApp 71847037 para orientarte.',
  },
  {
    question: '¿Atienden emergencias?',
    answer:
      'Nuestro sitio permite solicitar citas y pedir información. Si tienes una emergencia que comprometa tu vida, acude al servicio de emergencias más cercano.',
  },
  {
    question: '¿Puedo solicitar estudios de laboratorio sin orden médica?',
    answer:
      'Algunos estudios pueden realizarse sin orden médica y otros requieren indicación profesional. Consulta con recepción antes de reservar tu estudio.',
  },
];
