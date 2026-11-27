export type RiskLevel = 'Alta' | 'Media' | 'Baja'
export type CaseStatus = 'Pendiente' | 'En revisión' | 'Escalada' | 'Descartada' | 'Relevante'

export interface Evidence {
  id: string
  title: string
  detail: string
  source: string
  confidence: number
  age: string
  type: 'network' | 'behavior' | 'rule' | 'context'
}

export interface AlertCase {
  id: string
  applicant: string
  district: string
  product: string
  created: string
  score: number
  risk: RiskLevel
  status: CaseStatus
  summary: string
  type: string
  connections: number
  evidence: Evidence[]
}

export interface GraphNode {
  id: string
  label: string
  type: 'person' | 'application' | 'phone' | 'device' | 'address' | 'business'
  x: number
  y: number
}

export interface GraphEdge {
  from: string
  to: string
  label: string
  confidence: number
}

export const seedCases: AlertCase[] = [
  {
    id: 'R-2841',
    applicant: 'María C. Rojas',
    district: 'El Porvenir',
    product: 'Capital de trabajo',
    created: 'Hoy, 09:42',
    score: 91,
    risk: 'Alta',
    status: 'Pendiente',
    summary: 'Cuatro solicitudes recientes conectadas por un dispositivo y dos teléfonos.',
    type: 'Dispositivo compartido',
    connections: 8,
    evidence: [
      { id: 'EV-041', title: 'Dispositivo recurrente', detail: 'El dispositivo DEV-7K2 aparece en 4 solicitudes en un intervalo de 36 horas.', source: 'Registro de solicitud · 18–19 nov', confidence: 98, age: 'hace 2 h', type: 'network' },
      { id: 'EV-042', title: 'Secuencia de solicitudes', detail: 'Cuatro solicitudes del mismo producto ingresaron en menos de 2 días.', source: 'Eventos de originación · ventana 7 días', confidence: 96, age: 'hace 2 h', type: 'behavior' },
      { id: 'EV-043', title: 'Contacto no declarado', detail: 'El teléfono +51 944 •• 182 aparece en tres perfiles sin vínculo declarado.', source: 'Datos de contacto normalizados', confidence: 87, age: 'hace 1 h', type: 'rule' },
    ],
  },
  {
    id: 'R-2839',
    applicant: 'Luis A. Villanueva',
    district: 'La Esperanza',
    product: 'Crédito negocio',
    created: 'Hoy, 08:17',
    score: 73,
    risk: 'Media',
    status: 'En revisión',
    summary: 'Coincidencia probable de dirección entre dos negocios distintos.',
    type: 'Dirección probable',
    connections: 5,
    evidence: [
      { id: 'EV-038', title: 'Dirección similar', detail: 'Dos domicilios comparten 82 % de similitud textual; falta confirmar interior.', source: 'Normalización de direcciones', confidence: 71, age: 'hace 4 h', type: 'network' },
      { id: 'EV-039', title: 'Actividad cercana', detail: 'Solicitudes del mismo rubro a 3 días de diferencia.', source: 'Solicitudes de crédito · ventana 30 días', confidence: 90, age: 'hace 4 h', type: 'behavior' },
    ],
  },
  {
    id: 'R-2836',
    applicant: 'Rosa M. Huamán',
    district: 'Florencia de Mora',
    product: 'Crédito grupal',
    created: 'Ayer, 16:05',
    score: 28,
    risk: 'Baja',
    status: 'Relevante',
    summary: 'Dirección compartida explicada por vínculo familiar declarado.',
    type: 'Vínculo legítimo',
    connections: 3,
    evidence: [
      { id: 'EV-034', title: 'Domicilio compartido', detail: 'Dos solicitantes comparten dirección y declaran parentesco en sus referencias.', source: 'Formulario de solicitud · vínculo declarado', confidence: 99, age: 'hace 1 día', type: 'context' },
      { id: 'EV-035', title: 'Dispositivos distintos', detail: 'Las solicitudes se originaron desde dispositivos diferentes con 4 meses de separación.', source: 'Registro de solicitud · historial', confidence: 96, age: 'hace 1 día', type: 'context' },
    ],
  },
  {
    id: 'R-2831',
    applicant: 'Jorge E. Saldaña',
    district: 'Víctor Larco',
    product: 'Capital de trabajo',
    created: 'Ayer, 13:28',
    score: 86,
    risk: 'Alta',
    status: 'Pendiente',
    summary: 'Tres negocios comparten contacto y muestran solicitudes con patrón repetido.',
    type: 'Red de negocios',
    connections: 7,
    evidence: [
      { id: 'EV-029', title: 'Teléfono compartido', detail: 'Tres negocios sin relación declarada utilizan el mismo número de contacto.', source: 'Datos de contacto normalizados', confidence: 94, age: 'hace 1 día', type: 'network' },
      { id: 'EV-030', title: 'Patrón de montos', detail: 'Montos solicitados con una variación menor a 3 % en una ventana de 5 días.', source: 'Solicitudes de crédito · ventana 30 días', confidence: 91, age: 'hace 1 día', type: 'behavior' },
      { id: 'EV-031', title: 'Regla R-04 activada', detail: 'Contacto compartido por 3 o más entidades no vinculadas.', source: 'Motor de reglas · v1.3', confidence: 100, age: 'hace 1 día', type: 'rule' },
    ],
  },
  {
    id: 'R-2827',
    applicant: 'Carmen P. León',
    district: 'Moche',
    product: 'Crédito grupal',
    created: '20 nov, 11:12',
    score: 34,
    risk: 'Baja',
    status: 'Descartada',
    summary: 'Equipo de acceso comunitario compartido; sin recurrencia individual.',
    type: 'Dispositivo compartido',
    connections: 4,
    evidence: [
      { id: 'EV-021', title: 'Equipo compartido', detail: 'El dispositivo coincide con un punto de acceso comunal utilizado por 12 personas.', source: 'Catálogo sintético de puntos comunales', confidence: 91, age: 'hace 3 días', type: 'context' },
      { id: 'EV-022', title: 'Sin conexiones adicionales', detail: 'No se encontraron teléfonos, domicilios ni secuencias coincidentes.', source: 'Grafo local · profundidad 2', confidence: 98, age: 'hace 3 días', type: 'network' },
    ],
  },
  {
    id: 'R-2822',
    applicant: 'Pedro R. Castañeda',
    district: 'La Esperanza',
    product: 'Crédito negocio',
    created: '19 nov, 15:44',
    score: 79,
    risk: 'Media',
    status: 'Escalada',
    summary: 'Relación indirecta entre referencias y solicitudes de terceros.',
    type: 'Cadena indirecta',
    connections: 6,
    evidence: [
      { id: 'EV-014', title: 'Referencia recurrente', detail: 'Una referencia declarada aparece también en dos solicitudes de terceros.', source: 'Referencias declaradas · historial 60 días', confidence: 83, age: 'hace 4 días', type: 'network' },
      { id: 'EV-015', title: 'Vínculo indirecto', detail: 'Se observa una conexión de dos saltos mediante un negocio común.', source: 'Grafo de relaciones · profundidad 2', confidence: 78, age: 'hace 4 días', type: 'network' },
    ],
  },
]

export const seedGraph: Record<string, { nodes: GraphNode[]; edges: GraphEdge[] }> = {
  'R-2841': {
    nodes: [
      { id: 'maria', label: 'María Rojas', type: 'person', x: 50, y: 47 },
      { id: 'app1', label: 'Solicitud 2841', type: 'application', x: 22, y: 23 },
      { id: 'phone1', label: '944 •• 182', type: 'phone', x: 75, y: 19 },
      { id: 'dev1', label: 'DEV-7K2', type: 'device', x: 80, y: 63 },
      { id: 'person2', label: 'Solicitante B', type: 'person', x: 45, y: 83 },
      { id: 'app2', label: 'Solicitud 2838', type: 'application', x: 19, y: 69 },
      { id: 'phone2', label: '944 •• 390', type: 'phone', x: 23, y: 45 },
      { id: 'biz', label: 'Comercial Norte', type: 'business', x: 59, y: 15 },
      { id: 'person3', label: 'Solicitante C', type: 'person', x: 85, y: 87 },
    ],
    edges: [
      { from: 'maria', to: 'app1', label: 'solicita', confidence: 99 },
      { from: 'maria', to: 'phone1', label: 'contacto', confidence: 98 },
      { from: 'maria', to: 'dev1', label: 'dispositivo', confidence: 98 },
      { from: 'person2', to: 'app2', label: 'solicita', confidence: 99 },
      { from: 'person2', to: 'dev1', label: 'dispositivo', confidence: 97 },
      { from: 'person2', to: 'phone2', label: 'contacto', confidence: 89 },
      { from: 'person3', to: 'dev1', label: 'dispositivo', confidence: 96 },
      { from: 'person3', to: 'phone1', label: 'contacto', confidence: 84 },
      { from: 'biz', to: 'phone1', label: 'contacto', confidence: 72 },
    ],
  },
  'R-2839': {
    nodes: [
      { id: 'luis', label: 'Luis Villanueva', type: 'person', x: 50, y: 50 },
      { id: 'app', label: 'Solicitud 2839', type: 'application', x: 21, y: 25 },
      { id: 'address1', label: 'Av. Perú 124', type: 'address', x: 75, y: 22 },
      { id: 'biz1', label: 'Taller El Sol', type: 'business', x: 78, y: 73 },
      { id: 'person2', label: 'Solicitante D', type: 'person', x: 24, y: 75 },
      { id: 'address2', label: 'Av. Perú 124-A', type: 'address', x: 51, y: 87 },
    ],
    edges: [
      { from: 'luis', to: 'app', label: 'solicita', confidence: 99 },
      { from: 'luis', to: 'address1', label: 'domicilio', confidence: 97 },
      { from: 'luis', to: 'biz1', label: 'propietario', confidence: 91 },
      { from: 'person2', to: 'address2', label: 'domicilio', confidence: 82 },
      { from: 'address2', to: 'address1', label: 'similitud', confidence: 71 },
    ],
  },
  'R-2836': {
    nodes: [
      { id: 'rosa', label: 'Rosa Huamán', type: 'person', x: 49, y: 33 },
      { id: 'person2', label: 'Solicitante E', type: 'person', x: 49, y: 75 },
      { id: 'address', label: 'Domicilio familiar', type: 'address', x: 80, y: 54 },
      { id: 'app1', label: 'Solicitud 2836', type: 'application', x: 19, y: 19 },
      { id: 'app2', label: 'Solicitud grupal', type: 'application', x: 20, y: 83 },
    ],
    edges: [
      { from: 'rosa', to: 'app1', label: 'solicita', confidence: 99 },
      { from: 'person2', to: 'app2', label: 'solicita', confidence: 99 },
      { from: 'rosa', to: 'address', label: 'domicilio', confidence: 99 },
      { from: 'person2', to: 'address', label: 'domicilio', confidence: 99 },
      { from: 'rosa', to: 'person2', label: 'parentesco declarado', confidence: 99 },
    ],
  },
  'R-2831': {
    nodes: [
      { id: 'jorge', label: 'Jorge Saldaña', type: 'person', x: 50, y: 49 },
      { id: 'biz1', label: 'Negocio A', type: 'business', x: 20, y: 22 },
      { id: 'biz2', label: 'Negocio B', type: 'business', x: 22, y: 78 },
      { id: 'biz3', label: 'Negocio C', type: 'business', x: 78, y: 22 },
      { id: 'phone', label: '967 •• 510', type: 'phone', x: 78, y: 76 },
      { id: 'app', label: 'Solicitud 2831', type: 'application', x: 51, y: 12 },
    ],
    edges: [
      { from: 'jorge', to: 'biz1', label: 'propietario', confidence: 96 },
      { from: 'jorge', to: 'biz2', label: 'referencia', confidence: 84 },
      { from: 'biz1', to: 'phone', label: 'contacto', confidence: 94 },
      { from: 'biz2', to: 'phone', label: 'contacto', confidence: 94 },
      { from: 'biz3', to: 'phone', label: 'contacto', confidence: 92 },
      { from: 'jorge', to: 'app', label: 'solicita', confidence: 99 },
    ],
  },
}

export const initialWeights = {
  conectividad: 25,
  estructura: 20,
  comportamiento: 20,
  evidencia: 15,
  reglas: 20,
}

export const demoValidationCounts = {
  truePositive: 21,
  falsePositive: 4,
  falseNegative: 6,
  trueNegative: 29,
}

const { truePositive, falsePositive, falseNegative, trueNegative } = demoValidationCounts
const precision = truePositive / (truePositive + falsePositive)
const recall = truePositive / (truePositive + falseNegative)

export const demoMetrics = {
  precision,
  recall,
  f1: (2 * precision * recall) / (precision + recall),
  falsePositiveRate: falsePositive / (falsePositive + trueNegative),
  investigationMinutes: 18,
  verifiedEvidence: 0.92,
}

export function createDemoCases(): AlertCase[] {
  return structuredClone(seedCases)
}
