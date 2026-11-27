export type EntityType = 'persona' | 'negocio' | 'solicitud' | 'telefono' | 'dispositivo' | 'direccion' | 'referencia'
export type RiskLevel = 'Alta' | 'Media' | 'Baja'
export type CaseStatus = 'Pendiente' | 'En revisión' | 'Escalada' | 'Descartada' | 'Relevante'
export type RelationDirection = 'saliente' | 'bidireccional'

export interface EntityAttribute { label: string; value: string }
export interface ActivityEvent { at: string; label: string; detail?: string }

export interface Entity {
  id: string
  type: EntityType
  label: string
  x: number
  y: number
  attributes: EntityAttribute[]
  activity: ActivityEvent[]
}

export interface Relation {
  id: string
  from: string
  to: string
  type: string
  direction: RelationDirection
  confidence: number
  context: string
  since: string
}

export type EvidenceKind = 'network' | 'behavior' | 'rule' | 'context'

export interface Evidence {
  id: string
  kind: EvidenceKind
  title: string
  detail: string
  source: string
  confidence: number
  at: string
  relationIds: string[]
}

export interface CaseAlert {
  id: string
  title: string
  severity: RiskLevel
  detectedAt: string
  trigger: string
  relationIds: string[]
  evidenceIds: string[]
}

export interface CaseTimelineEvent { at: string; label: string }

export interface AlertCase {
  id: string
  clientIds: string[]
  product: string
  score: number
  risk: RiskLevel
  status: CaseStatus
  pattern: string
  summary: string
  entityIds: string[]
  relationIds: string[]
  evidence: Evidence[]
  alerts: CaseAlert[]
  timeline: CaseTimelineEvent[]
}

type AttrTuple = [label: string, value: string]
type ActTuple = [at: string, label: string, detail?: string]

function ent(id: string, type: EntityType, label: string, x: number, y: number, attributes: AttrTuple[] = [], activity: ActTuple[] = []): Entity {
  return {
    id, type, label, x, y,
    attributes: attributes.map(([label, value]) => ({ label, value })),
    activity: activity.map(([at, eventLabel, detail]) => ({ at, label: eventLabel, detail })),
  }
}

function rel(id: string, from: string, to: string, type: string, confidence: number, context: string, since: string, direction: RelationDirection = 'saliente'): Relation {
  return { id, from, to, type, direction, confidence, context, since }
}

export const worldSize = { width: 1400, height: 900 }

export const entities: Entity[] = [
  // Red de R-2841 · dispositivo compartido
  ent('p-maria', 'persona', 'María C. Rojas', 215, 210, [
    ['Documento', 'DNI 41••••21'], ['Distrito', 'El Porvenir'], ['Ocupación', 'Comerciante'], ['Registrada', 'ene 2024'],
  ], [
    ['2026-11-26T09:42', 'Solicitud S-2841 registrada', 'Canal digital · Capital de trabajo S/ 12 000'],
    ['2026-11-26T09:58', 'Verificación de identidad completada', 'Coincidencia biométrica confirmada'],
    ['2026-11-27T08:15', 'Consulta de estado de la solicitud'],
  ]),
  ent('s-2841', 'solicitud', 'S-2841', 110, 115, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 12 000'], ['Estado', 'En evaluación'], ['Registrada', '26 nov 2026 · 09:42'],
  ], [
    ['2026-11-26T09:42', 'Solicitud creada'],
    ['2026-11-27T09:42', 'Alerta AL-901 generada por el motor de detección'],
  ]),
  ent('d-7k2', 'dispositivo', 'DEV-7K2', 335, 110, [
    ['Tipo', 'Smartphone Android'], ['Primer registro', '18 nov 2026'],
  ], [
    ['2026-11-26T09:42', 'Sesión · S-2841', 'Conexión registrada desde Trujillo'],
    ['2026-11-26T21:10', 'Sesión · S-2838'],
    ['2026-11-27T07:55', 'Sesión · S-2835'],
  ]),
  ent('t-944182', 'telefono', '944 •• 182', 95, 300, [
    ['Operador', 'registro interno'], ['Visto por primera vez', '26 nov 2026'],
  ], [
    ['2026-11-26T09:50', 'Declarado en S-2841'],
    ['2026-11-27T07:58', 'Aparece en S-2835 sin haber sido declarado'],
  ]),
  ent('p-elena', 'persona', 'Elena V. Ramírez', 310, 315, [
    ['Documento', 'DNI 42••••07'], ['Distrito', 'Trujillo'], ['Ocupación', 'Vendedora'],
  ], [
    ['2026-11-26T21:05', 'Solicitud S-2838 registrada'],
  ]),
  ent('s-2838', 'solicitud', 'S-2838', 420, 215, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 11 500'], ['Estado', 'En evaluación'], ['Registrada', '26 nov 2026 · 21:05'],
  ], [
    ['2026-11-26T21:05', 'Solicitud creada'],
  ]),
  ent('p-carlos', 'persona', 'Carlos M. Díaz', 185, 430, [
    ['Documento', 'DNI 44••••93'], ['Distrito', 'El Porvenir'], ['Ocupación', 'Comerciante'],
  ], [
    ['2026-11-27T07:50', 'Solicitud S-2835 registrada'],
  ]),
  ent('s-2835', 'solicitud', 'S-2835', 350, 415, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 11 800'], ['Estado', 'En evaluación'], ['Registrada', '27 nov 2026 · 07:50'],
  ], [
    ['2026-11-27T07:50', 'Solicitud creada'],
  ]),
  ent('b-norte', 'negocio', 'Comercial Norte', 75, 430, [
    ['Rubro', 'Importación'], ['RUC', '10••••33'],
  ], [
    ['2026-11-20T10:00', 'Ficha comercial actualizada', 'Incluye el teléfono 944 •• 182'],
  ]),

  // Red de R-2831 · negocios con contacto compartido
  ent('p-jorge', 'persona', 'Jorge E. Saldaña', 770, 170, [
    ['Documento', 'DNI 45••••58'], ['Distrito', 'La Esperanza'], ['Ocupación', 'Empresario'],
  ], [
    ['2026-11-24T15:30', 'Solicitud S-2831 registrada', 'Crédito negocio · S/ 20 000'],
    ['2026-11-25T16:20', 'Alerta AL-895 generada por el motor de detección'],
  ]),
  ent('b-andina', 'negocio', 'Distribuidora Andina', 620, 60, [
    ['Rubro', 'Abarrotes'], ['RUC', '20••••41'], ['Representante', 'Jorge E. Saldaña'],
  ], [
    ['2026-11-24T15:20', 'Ficha comercial consultada'],
  ]),
  ent('b-union', 'negocio', 'Bazar La Unión', 900, 70, [
    ['Rubro', 'Ropa'], ['RUC', '20••••67'], ['Representante', 'Ana L. Torres'],
  ], [
    ['2026-11-25T10:00', 'Ficha comercial actualizada'],
  ]),
  ent('b-milagro', 'negocio', 'Comercial Milagro', 900, 240, [
    ['Rubro', 'Abarrotes'], ['RUC', '20••••92'], ['Representante', 'Raúl P. Sánchez'],
  ], [
    ['2026-11-25T11:00', 'Ficha comercial actualizada'],
  ]),
  ent('t-967510', 'telefono', '967 •• 510', 770, 300, [
    ['Operador', 'registro interno'], ['Visto por primera vez', '24 nov 2026'],
  ], [
    ['2026-11-24T15:32', 'Declarado en S-2831'],
    ['2026-11-25T10:05', 'Aparece en ficha de Bazar La Unión'],
    ['2026-11-25T11:02', 'Aparece en ficha de Comercial Milagro'],
  ]),
  ent('s-2831', 'solicitud', 'S-2831', 670, 120, [
    ['Producto', 'Crédito negocio'], ['Monto', 'S/ 20 000'], ['Estado', 'En evaluación'], ['Registrada', '24 nov 2026 · 15:30'],
  ], [
    ['2026-11-24T15:30', 'Solicitud creada'],
  ]),
  ent('p-ana', 'persona', 'Ana L. Torres', 560, 230, [
    ['Documento', 'DNI 46••••12'], ['Distrito', 'Víctor Larco'], ['Ocupación', 'Comerciante'],
  ], [
    ['2026-11-25T10:12', 'Solicitud S-2828 registrada'],
  ]),
  ent('s-2828', 'solicitud', 'S-2828', 500, 320, [
    ['Producto', 'Crédito negocio'], ['Monto', 'S/ 19 600'], ['Estado', 'En evaluación'], ['Registrada', '25 nov 2026 · 10:12'],
  ], [
    ['2026-11-25T10:12', 'Solicitud creada'],
  ]),
  ent('p-raul', 'persona', 'Raúl P. Sánchez', 950, 370, [
    ['Documento', 'DNI 47••••30'], ['Distrito', 'La Esperanza'], ['Ocupación', 'Comerciante'],
  ], [
    ['2026-11-25T11:05', 'Solicitud S-2825 registrada'],
  ]),
  ent('s-2825', 'solicitud', 'S-2825', 1020, 430, [
    ['Producto', 'Crédito negocio'], ['Monto', 'S/ 19 900'], ['Estado', 'En evaluación'], ['Registrada', '25 nov 2026 · 11:05'],
  ], [
    ['2026-11-25T11:05', 'Solicitud creada'],
  ]),

  // Red de R-2839 · dirección probable
  ent('p-luis', 'persona', 'Luis A. Villanueva', 1140, 430, [
    ['Documento', 'DNI 43••••77'], ['Distrito', 'La Esperanza'], ['Ocupación', 'Técnico'],
  ], [
    ['2026-11-26T08:17', 'Solicitud S-2839 registrada'],
  ]),
  ent('s-2839', 'solicitud', 'S-2839', 1050, 360, [
    ['Producto', 'Crédito negocio'], ['Monto', 'S/ 15 000'], ['Estado', 'En evaluación'], ['Registrada', '26 nov 2026 · 08:17'],
  ], [
    ['2026-11-26T08:17', 'Solicitud creada'],
  ]),
  ent('b-taller', 'negocio', 'Taller El Sol', 1250, 350, [
    ['Rubro', 'Mecánica'], ['RUC', '20••••15'], ['Representante', 'Luis A. Villanueva'],
  ], [
    ['2026-11-26T08:20', 'Ficha comercial consultada'],
  ]),
  ent('a-peru124', 'direccion', 'Av. Perú 124', 1140, 540, [
    ['Distrito', 'La Esperanza'], ['Tipo', 'Casa'],
  ], [
    ['2026-11-26T08:17', 'Declarada como domicilio en S-2839'],
  ]),
  ent('a-peru124a', 'direccion', 'Av. Perú 124-A', 1000, 590, [
    ['Distrito', 'La Esperanza'], ['Tipo', 'Casa · interior A'],
  ], [
    ['2026-11-23T16:40', 'Declarada como domicilio en S-2834'],
  ]),
  ent('p-oscar', 'persona', 'Óscar R. Peña', 905, 530, [
    ['Documento', 'DNI 48••••24'], ['Distrito', 'La Esperanza'], ['Ocupación', 'Comerciante'],
  ], [
    ['2026-11-23T16:40', 'Solicitud S-2834 registrada'],
  ]),
  ent('s-2834', 'solicitud', 'S-2834', 830, 600, [
    ['Producto', 'Crédito negocio'], ['Monto', 'S/ 14 700'], ['Estado', 'En evaluación'], ['Registrada', '23 nov 2026 · 16:40'],
  ], [
    ['2026-11-23T16:40', 'Solicitud creada'],
  ]),

  // Red de R-2836 · vínculo familiar legítimo
  ent('p-rosa', 'persona', 'Rosa M. Huamán', 520, 740, [
    ['Documento', 'DNI 40••••66'], ['Distrito', 'Florencia de Mora'], ['Ocupación', 'Artesana'],
  ], [
    ['2026-11-24T08:30', 'Solicitud S-2836 registrada', 'Crédito grupal · S/ 8 000'],
    ['2026-11-24T09:10', 'Alerta AL-870 generada y contextualizada'],
  ]),
  ent('a-familiar', 'direccion', 'Los Geranios 145', 620, 680, [
    ['Distrito', 'Florencia de Mora'], ['Tipo', 'Vivienda familiar'],
  ], [
    ['2026-11-24T08:30', 'Declarada como domicilio en S-2836'],
    ['2026-11-25T14:20', 'Declarada como domicilio en S-2820'],
  ]),
  ent('s-2836', 'solicitud', 'S-2836', 430, 820, [
    ['Producto', 'Crédito grupal'], ['Monto', 'S/ 8 000'], ['Estado', 'En evaluación'], ['Registrada', '24 nov 2026 · 08:30'],
  ], [
    ['2026-11-24T08:30', 'Solicitud creada'],
  ]),
  ent('p-vicente', 'persona', 'Vicente H. Torres', 760, 740, [
    ['Documento', 'DNI 40••••90'], ['Distrito', 'Florencia de Mora'], ['Ocupación', 'Albañil'],
  ], [
    ['2026-11-25T14:20', 'Solicitud S-2820 registrada'],
  ]),
  ent('s-2820', 'solicitud', 'S-2820', 880, 700, [
    ['Producto', 'Crédito grupal'], ['Monto', 'S/ 8 000'], ['Estado', 'En evaluación'], ['Registrada', '25 nov 2026 · 14:20'],
  ], [
    ['2026-11-25T14:20', 'Solicitud creada'],
  ]),
  ent('d-rosa', 'dispositivo', 'DEV-3F8', 430, 650, [
    ['Tipo', 'Smartphone Android'], ['Primer registro', '22 nov 2026'],
  ], [
    ['2026-11-24T08:30', 'Sesión · S-2836'],
  ]),
  ent('d-vic', 'dispositivo', 'DEV-9Q1', 880, 820, [
    ['Tipo', 'Smartphone Android'], ['Primer registro', '19 nov 2026'],
  ], [
    ['2026-11-25T14:20', 'Sesión · S-2820'],
  ]),

  // Red de R-2827 · equipo comunal
  ent('p-carmen', 'persona', 'Carmen P. León', 1080, 690, [
    ['Documento', 'DNI 42••••39'], ['Distrito', 'Moche'], ['Ocupación', 'Agricultora'],
  ], [
    ['2026-11-20T11:12', 'Solicitud S-2827 registrada'],
    ['2026-11-21T11:30', 'Alerta AL-858 generada y contextualizada'],
  ]),
  ent('s-2827', 'solicitud', 'S-2827', 985, 745, [
    ['Producto', 'Crédito grupal'], ['Monto', 'S/ 6 500'], ['Estado', 'En evaluación'], ['Registrada', '20 nov 2026 · 11:12'],
  ], [
    ['2026-11-20T11:12', 'Solicitud creada'],
  ]),
  ent('d-4k9', 'dispositivo', 'CPA-4K9', 1185, 630, [
    ['Tipo', 'Punto de acceso comunal'], ['Usuarios registrados', '12 personas'],
  ], [
    ['2026-11-20T11:10', 'Sesión · S-2827', 'Equipo de uso compartido del barrio'],
  ]),
  ent('a-moche', 'direccion', 'Mz. C Lt. 12 · Moche', 1010, 820, [
    ['Distrito', 'Moche'], ['Tipo', 'Vivienda'],
  ], [
    ['2026-11-20T11:12', 'Declarada como domicilio en S-2827'],
  ]),
  ent('t-920451', 'telefono', '920 •• 451', 1235, 775, [
    ['Operador', 'registro interno'], ['Visto por primera vez', '20 nov 2026'],
  ], [
    ['2026-11-20T11:15', 'Declarado en S-2827'],
  ]),

  // Red de R-2822 · cadena indirecta por referencias
  ent('p-pedro', 'persona', 'Pedro R. Castañeda', 150, 590, [
    ['Documento', 'DNI 44••••51'], ['Distrito', 'La Esperanza'], ['Ocupación', 'Constructor'],
  ], [
    ['2026-11-19T15:44', 'Solicitud S-2822 registrada', 'Capital de trabajo · S/ 18 000'],
  ]),
  ent('s-2822', 'solicitud', 'S-2822', 60, 645, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 18 000'], ['Estado', 'En evaluación'], ['Registrada', '19 nov 2026 · 15:44'],
  ], [
    ['2026-11-19T15:44', 'Solicitud creada'],
    ['2026-11-19T15:46', 'Referencia Julia R. Meléndez declarada'],
  ]),
  ent('r-julia', 'referencia', 'Julia R. Meléndez', 265, 655, [
    ['Rol', 'Referencia personal'], ['Solicitada en', '3 solicitudes'],
  ], [
    ['2026-11-17T12:45', 'Confirmada como referencia en S-2816'],
    ['2026-11-18T10:05', 'Confirmada como referencia en S-2819'],
    ['2026-11-19T15:46', 'Confirmada como referencia en S-2822'],
  ]),
  ent('p-teresa', 'persona', 'Teresa Q. Ávalos', 395, 560, [
    ['Documento', 'DNI 46••••18'], ['Distrito', 'Trujillo'], ['Ocupación', 'Operaria'],
  ], [
    ['2026-11-18T10:02', 'Solicitud S-2819 registrada'],
  ]),
  ent('s-2819', 'solicitud', 'S-2819', 495, 510, [
    ['Producto', 'Consumo'], ['Monto', 'S/ 9 000'], ['Estado', 'En evaluación'], ['Registrada', '18 nov 2026 · 10:02'],
  ], [
    ['2026-11-18T10:02', 'Solicitud creada'],
  ]),
  ent('p-tero', 'persona', 'Teófilo M. Quispe', 350, 730, [
    ['Documento', 'DNI 45••••84'], ['Distrito', 'Trujillo'], ['Ocupación', 'Operario'],
  ], [
    ['2026-11-17T12:40', 'Solicitud S-2816 registrada'],
  ]),
  ent('s-2816', 'solicitud', 'S-2816', 455, 780, [
    ['Producto', 'Consumo'], ['Monto', 'S/ 9 200'], ['Estado', 'En evaluación'], ['Registrada', '17 nov 2026 · 12:40'],
  ], [
    ['2026-11-17T12:40', 'Solicitud creada'],
  ]),
  ent('b-obra', 'negocio', 'Constructora Víctor Larco', 560, 650, [
    ['Rubro', 'Construcción'], ['RUC', '20••••08'],
  ], [
    ['2026-11-10T09:00', 'Planilla registral actualizada', 'Incluye a dos referenciados del caso'],
  ]),

  // Entidades de contexto compartido y portafolio de fondo
  ent('a-sanmarcos', 'direccion', 'San Marcos 115', 600, 420, [
    ['Distrito', 'Trujillo'], ['Tipo', 'Edificio multifamiliar'],
  ], [
    ['2026-11-25T11:10', 'Declarada como domicilio en S-2825', 'Unidad 302'],
    ['2026-11-26T09:30', 'Declarada como domicilio en S-2812', 'Unidad 105'],
  ]),
  ent('p-lucia', 'persona', 'Lucía P. Sánchez', 680, 480, [
    ['Documento', 'DNI 41••••44'], ['Distrito', 'Trujillo'], ['Ocupación', 'Docente'],
  ], [
    ['2026-11-26T09:30', 'Solicitud S-2812 registrada', 'Unidad 105 del mismo edificio'],
  ]),
  ent('p-miguel', 'persona', 'Miguel A. Flores', 1300, 830, [
    ['Documento', 'DNI 43••••15'], ['Distrito', 'Huanchaco'], ['Ocupación', 'Pescador'],
  ], [
    ['2026-11-22T09:30', 'Solicitud S-2801 registrada'],
  ]),
  ent('s-2801', 'solicitud', 'S-2801', 1380, 880, [
    ['Producto', 'Consumo'], ['Monto', 'S/ 3 000'], ['Estado', 'Desembolsada'], ['Registrada', '22 nov 2026 · 09:30'],
  ], [
    ['2026-11-22T09:30', 'Solicitud creada'],
  ]),
  ent('t-901555', 'telefono', '901 •• 555', 1180, 880, [
    ['Operador', 'registro interno'], ['Visto por primera vez', '22 nov 2026'],
  ], [
    ['2026-11-22T09:32', 'Declarado en S-2801'],
  ]),
]

export const relations: Relation[] = [
  // R-2841
  rel('rel-m1', 'p-maria', 's-2841', 'solicita', 99, 'Solicitud registrada por canal digital.', '2026-11-26T09:42'),
  rel('rel-m2', 'p-maria', 't-944182', 'contacto', 98, 'Número declarado en la solicitud S-2841.', '2026-11-26T09:42'),
  rel('rel-m3', 'p-maria', 'd-7k2', 'usó dispositivo', 97, 'Sesión de origen de la solicitud S-2841.', '2026-11-26T09:42'),
  rel('rel-e1', 'p-elena', 's-2838', 'solicita', 99, 'Solicitud registrada por canal digital.', '2026-11-26T21:05'),
  rel('rel-e2', 'p-elena', 'd-7k2', 'usó dispositivo', 96, 'Sesión 26 nov 21:10, once horas después de María.', '2026-11-26T21:10'),
  rel('rel-c1', 'p-carlos', 's-2835', 'solicita', 99, 'Solicitud registrada por canal digital.', '2026-11-27T07:50'),
  rel('rel-c2', 'p-carlos', 'd-7k2', 'usó dispositivo', 96, 'Sesión 27 nov 07:55 dentro de la ventana de 36 horas.', '2026-11-27T07:55'),
  rel('rel-c3', 'p-carlos', 't-944182', 'contacto', 84, 'Número no declarado en la solicitud S-2835.', '2026-11-27T07:58'),
  rel('rel-b1', 'b-norte', 't-944182', 'contacto', 72, 'Mismo número en ficha comercial actualizada en noviembre.', '2026-11-20T10:00'),
  // R-2831
  rel('rel-j1', 'p-jorge', 'b-andina', 'propietario de', 96, 'Titularidad declarada en la solicitud S-2831.', '2026-11-24T15:30'),
  rel('rel-j2', 'p-jorge', 's-2831', 'solicita', 99, 'Crédito negocio por S/ 20 000.', '2026-11-24T15:30'),
  rel('rel-j3', 'b-andina', 't-967510', 'contacto', 94, 'Número declarado en la ficha comercial.', '2026-11-24T15:32'),
  rel('rel-j4', 'b-union', 't-967510', 'contacto', 94, 'Mismo número declarado por Bazar La Unión.', '2026-11-25T10:05'),
  rel('rel-j5', 'b-milagro', 't-967510', 'contacto', 92, 'Mismo número en ficha comercial de Comercial Milagro.', '2026-11-25T11:02'),
  rel('rel-j6', 'p-ana', 'b-union', 'propietaria de', 91, 'Titularidad declarada en la solicitud S-2828.', '2026-11-25T10:12'),
  rel('rel-ana1', 'p-ana', 's-2828', 'solicita', 99, 'Crédito negocio por S/ 19 600.', '2026-11-25T10:12'),
  rel('rel-raul1', 'p-raul', 'b-milagro', 'propietario de', 90, 'Titularidad declarada en la solicitud S-2825.', '2026-11-25T11:05'),
  rel('rel-raul2', 'p-raul', 's-2825', 'solicita', 99, 'Crédito negocio por S/ 19 900.', '2026-11-25T11:05'),
  rel('rel-raul3', 'p-raul', 'a-sanmarcos', 'domicilio en', 95, 'Unidad 302 del edificio.', '2026-11-25T11:10'),
  // R-2839
  rel('rel-lu1', 'p-luis', 's-2839', 'solicita', 99, 'Crédito negocio por S/ 15 000.', '2026-11-26T08:17'),
  rel('rel-lu2', 'p-luis', 'a-peru124', 'domicilio en', 97, 'Domicilio declarado en la solicitud.', '2026-11-26T08:17'),
  rel('rel-lu3', 'p-luis', 'b-taller', 'propietario de', 91, 'Negocio declarado en la solicitud S-2839.', '2026-11-26T08:20'),
  rel('rel-osc1', 'p-oscar', 's-2834', 'solicita', 99, 'Crédito negocio por S/ 14 700.', '2026-11-23T16:40'),
  rel('rel-osc2', 'p-oscar', 'a-peru124a', 'domicilio en', 88, 'Interior A sin confirmación documental.', '2026-11-23T16:40'),
  rel('rel-sim1', 'a-peru124', 'a-peru124a', 'similitud de dirección', 71, 'Coincidencia textual del 82 %; interior sin confirmar.', '2026-11-26T14:05', 'bidireccional'),
  // R-2836
  rel('rel-r1', 'p-rosa', 's-2836', 'solicita', 99, 'Crédito grupal por S/ 8 000.', '2026-11-24T08:30'),
  rel('rel-r2', 'p-rosa', 'a-familiar', 'domicilio en', 99, 'Vivienda familiar declarada.', '2026-11-24T08:30'),
  rel('rel-r3', 'p-rosa', 'd-rosa', 'usó dispositivo', 97, 'Dispositivo propio, sesión única.', '2026-11-24T08:30'),
  rel('rel-v1', 'p-vicente', 's-2820', 'solicita', 99, 'Crédito grupal por S/ 8 000.', '2026-11-25T14:20'),
  rel('rel-v2', 'p-vicente', 'a-familiar', 'domicilio en', 99, 'Parentesco declarado: hermano de Rosa Huamán.', '2026-11-25T14:20'),
  rel('rel-v3', 'p-vicente', 'd-vic', 'usó dispositivo', 97, 'Dispositivo distinto al de Rosa Huamán.', '2026-11-25T14:20'),
  rel('rel-fam', 'p-rosa', 'p-vicente', 'familiar de', 99, 'Vínculo declarado en las referencias de ambas solicitudes.', '2026-11-24T08:30', 'bidireccional'),
  // R-2827
  rel('rel-ca1', 'p-carmen', 's-2827', 'solicita', 99, 'Crédito grupal por S/ 6 500.', '2026-11-20T11:12'),
  rel('rel-ca2', 'p-carmen', 'd-4k9', 'usó dispositivo', 91, 'Punto de acceso comunal utilizado por 12 personas del barrio.', '2026-11-20T11:10'),
  rel('rel-ca3', 'p-carmen', 'a-moche', 'domicilio en', 94, 'Domicilio declarado en la solicitud.', '2026-11-20T11:12'),
  rel('rel-ca4', 'p-carmen', 't-920451', 'contacto', 93, 'Número declarado en la solicitud S-2827.', '2026-11-20T11:15'),
  // R-2822
  rel('rel-pd1', 'p-pedro', 's-2822', 'solicita', 99, 'Capital de trabajo por S/ 18 000.', '2026-11-19T15:44'),
  rel('rel-pd2', 's-2822', 'r-julia', 'declara referencia', 97, 'Referencia personal declarada por Pedro Castañeda.', '2026-11-19T15:46'),
  rel('rel-t1', 's-2819', 'r-julia', 'declara referencia', 83, 'Misma referencia en solicitud de un tercero.', '2026-11-18T10:05'),
  rel('rel-t2', 's-2816', 'r-julia', 'declara referencia', 83, 'Misma referencia en solicitud de un tercero.', '2026-11-17T12:45'),
  rel('rel-t3', 'p-teresa', 's-2819', 'solicita', 99, 'Crédito de consumo por S/ 9 000.', '2026-11-18T10:02'),
  rel('rel-t4', 'p-tero', 's-2816', 'solicita', 99, 'Crédito de consumo por S/ 9 200.', '2026-11-17T12:40'),
  rel('rel-t5', 'p-teresa', 'b-obra', 'empleada en', 78, 'Vinculación laboral declarada en planilla registral.', '2026-11-10T09:00'),
  rel('rel-t6', 'p-tero', 'b-obra', 'empleado en', 76, 'Vinculación laboral declarada en planilla registral.', '2026-11-10T09:00'),
  // Contexto compartido y portafolio de fondo
  rel('rel-lucia1', 'p-lucia', 'a-sanmarcos', 'domicilio en', 93, 'Unidad 105; mismo edificio, unidad distinta a la de Raúl Sánchez.', '2026-11-26T09:30'),
  rel('rel-mg1', 'p-miguel', 's-2801', 'solicita', 99, 'Crédito de consumo por S/ 3 000.', '2026-11-22T09:30'),
  rel('rel-mg2', 'p-miguel', 't-901555', 'contacto', 97, 'Número declarado en la solicitud S-2801.', '2026-11-22T09:32'),
]

export const seedCases: AlertCase[] = [
  {
    id: 'R-2841',
    clientIds: ['p-maria', 'p-elena', 'p-carlos'],
    product: 'Capital de trabajo',
    score: 91,
    risk: 'Alta',
    status: 'Pendiente',
    pattern: 'Dispositivo compartido',
    summary: 'Tres solicitudes conectadas por un mismo dispositivo y un teléfono no declarado en una ventana de 22 horas.',
    entityIds: ['p-maria', 's-2841', 'd-7k2', 't-944182', 'p-elena', 's-2838', 'p-carlos', 's-2835', 'b-norte'],
    relationIds: ['rel-m1', 'rel-m2', 'rel-m3', 'rel-e1', 'rel-e2', 'rel-c1', 'rel-c2', 'rel-c3', 'rel-b1'],
    evidence: [
      {
        id: 'EV-041', kind: 'network', title: 'Dispositivo recurrente',
        detail: 'El dispositivo DEV-7K2 aparece en las sesiones de S-2841, S-2838 y S-2835 dentro de una ventana de 22 horas.',
        source: 'Registro de sesiones · ventana 36 h', confidence: 98, at: '2026-11-27T09:42',
        relationIds: ['rel-m3', 'rel-e2', 'rel-c2'],
      },
      {
        id: 'EV-042', kind: 'behavior', title: 'Secuencia de solicitudes',
        detail: 'Tres solicitudes del mismo producto ingresaron en menos de 24 horas con montos similares (S/ 11 500 a 12 000).',
        source: 'Eventos de originación', confidence: 96, at: '2026-11-27T09:42',
        relationIds: ['rel-m1', 'rel-e1', 'rel-c1'],
      },
      {
        id: 'EV-043', kind: 'rule', title: 'Contacto no declarado',
        detail: 'El teléfono 944 •• 182 aparece en S-2841, en S-2835 sin haber sido declarado y en la ficha de Comercial Norte.',
        source: 'Datos de contacto normalizados', confidence: 87, at: '2026-11-27T10:05',
        relationIds: ['rel-m2', 'rel-c3', 'rel-b1'],
      },
    ],
    alerts: [
      {
        id: 'AL-901', title: 'Dispositivo compartido en tres solicitudes', severity: 'Alta', detectedAt: '2026-11-27T09:42',
        trigger: 'Tres personas distintas registraron solicitudes desde el mismo dispositivo en menos de 24 horas.',
        relationIds: ['rel-m3', 'rel-e2', 'rel-c2'], evidenceIds: ['EV-041', 'EV-042'],
      },
      {
        id: 'AL-902', title: 'Contacto no declarado compartido', severity: 'Media', detectedAt: '2026-11-27T10:05',
        trigger: 'El teléfono declarado por María Rojas aparece también en una solicitud de un tercero y en un negocio.',
        relationIds: ['rel-m2', 'rel-c3', 'rel-b1'], evidenceIds: ['EV-043'],
      },
    ],
    timeline: [
      { at: '2026-11-26T09:42', label: 'S-2841 registrada por María Rojas' },
      { at: '2026-11-26T21:05', label: 'S-2838 registrada por Elena Ramírez' },
      { at: '2026-11-27T07:50', label: 'S-2835 registrada por Carlos Díaz' },
      { at: '2026-11-27T09:42', label: 'Alerta AL-901: dispositivo compartido detectado' },
      { at: '2026-11-27T10:05', label: 'Alerta AL-902: contacto no declarado detectado' },
    ],
  },
  {
    id: 'R-2831',
    clientIds: ['p-jorge', 'p-ana', 'p-raul'],
    product: 'Crédito negocio',
    score: 86,
    risk: 'Alta',
    status: 'Pendiente',
    pattern: 'Red de negocios',
    summary: 'Tres negocios sin relación declarada comparten el mismo contacto y sus solicitudes repiten montos con variación menor al 3 %.',
    entityIds: ['p-jorge', 'b-andina', 'b-union', 'b-milagro', 't-967510', 's-2831', 'p-ana', 's-2828', 'p-raul', 's-2825'],
    relationIds: ['rel-j1', 'rel-j2', 'rel-j3', 'rel-j4', 'rel-j5', 'rel-j6', 'rel-ana1', 'rel-raul1', 'rel-raul2'],
    evidence: [
      {
        id: 'EV-029', kind: 'network', title: 'Teléfono compartido por tres negocios',
        detail: 'Distribuidora Andina, Bazar La Unión y Comercial Milagro declaran el mismo número de contacto sin relación entre sí.',
        source: 'Datos de contacto normalizados', confidence: 94, at: '2026-11-25T16:20',
        relationIds: ['rel-j3', 'rel-j4', 'rel-j5'],
      },
      {
        id: 'EV-030', kind: 'behavior', title: 'Patrón de montos',
        detail: 'Las solicitudes S-2831, S-2828 y S-2825 varían menos del 3 % en monto dentro de una ventana de 5 días.',
        source: 'Eventos de originación · ventana 30 días', confidence: 91, at: '2026-11-25T16:22',
        relationIds: ['rel-j2', 'rel-ana1', 'rel-raul2'],
      },
      {
        id: 'EV-031', kind: 'rule', title: 'Regla R-04 activada',
        detail: 'Contacto compartido por tres o más entidades sin vínculo declarado entre ellas.',
        source: 'Motor de reglas · v1.3', confidence: 100, at: '2026-11-25T16:20',
        relationIds: ['rel-j3', 'rel-j4', 'rel-j5'],
      },
    ],
    alerts: [
      {
        id: 'AL-895', title: 'Contacto compartido por tres negocios', severity: 'Alta', detectedAt: '2026-11-25T16:20',
        trigger: 'Tres negocios sin relación declarada utilizan el mismo número de contacto.',
        relationIds: ['rel-j3', 'rel-j4', 'rel-j5'], evidenceIds: ['EV-029', 'EV-031'],
      },
      {
        id: 'AL-896', title: 'Montos repetidos en cinco días', severity: 'Media', detectedAt: '2026-11-25T16:22',
        trigger: 'Tres solicitudes vinculadas a los mismos negocios repiten montos con variación menor al 3 %.',
        relationIds: ['rel-j2', 'rel-ana1', 'rel-raul2'], evidenceIds: ['EV-030'],
      },
    ],
    timeline: [
      { at: '2026-11-24T15:30', label: 'S-2831 registrada por Jorge Saldaña' },
      { at: '2026-11-25T10:12', label: 'S-2828 registrada por Ana Torres' },
      { at: '2026-11-25T11:05', label: 'S-2825 registrada por Raúl Sánchez' },
      { at: '2026-11-25T16:20', label: 'Alerta AL-895: contacto compartido detectado' },
      { at: '2026-11-25T16:22', label: 'Alerta AL-896: patrón de montos detectado' },
    ],
  },
  {
    id: 'R-2839',
    clientIds: ['p-luis', 'p-oscar'],
    product: 'Crédito negocio',
    score: 73,
    risk: 'Media',
    status: 'En revisión',
    pattern: 'Dirección probable',
    summary: 'Coincidencia probable de dirección entre dos negocios del mismo rubro; falta confirmar el interior para descartar un vínculo legítimo.',
    entityIds: ['p-luis', 's-2839', 'b-taller', 'a-peru124', 'a-peru124a', 'p-oscar', 's-2834'],
    relationIds: ['rel-lu1', 'rel-lu2', 'rel-lu3', 'rel-osc1', 'rel-osc2', 'rel-sim1'],
    evidence: [
      {
        id: 'EV-038', kind: 'network', title: 'Dirección similar sin confirmar',
        detail: 'Av. Perú 124 y Av. Perú 124-A comparten un 82 % de similitud textual; el interior no ha sido confirmado.',
        source: 'Normalización de direcciones', confidence: 71, at: '2026-11-26T14:05',
        relationIds: ['rel-lu2', 'rel-osc2', 'rel-sim1'],
      },
      {
        id: 'EV-039', kind: 'behavior', title: 'Actividad cercana del mismo rubro',
        detail: 'S-2839 y S-2834 son solicitudes de crédito negocio registradas con tres días de diferencia.',
        source: 'Solicitudes de crédito · ventana 30 días', confidence: 90, at: '2026-11-26T14:05',
        relationIds: ['rel-lu1', 'rel-osc1'],
      },
    ],
    alerts: [
      {
        id: 'AL-889', title: 'Dirección probable sin confirmar', severity: 'Media', detectedAt: '2026-11-26T14:05',
        trigger: 'Dos solicitudes declaran domicilios con alta similitud textual en el mismo rubro.',
        relationIds: ['rel-lu2', 'rel-osc2', 'rel-sim1'], evidenceIds: ['EV-038', 'EV-039'],
      },
    ],
    timeline: [
      { at: '2026-11-23T16:40', label: 'S-2834 registrada por Óscar Peña' },
      { at: '2026-11-26T08:17', label: 'S-2839 registrada por Luis Villanueva' },
      { at: '2026-11-26T14:05', label: 'Alerta AL-889: dirección probable detectada' },
    ],
  },
  {
    id: 'R-2836',
    clientIds: ['p-rosa', 'p-vicente'],
    product: 'Crédito grupal',
    score: 28,
    risk: 'Baja',
    status: 'Relevante',
    pattern: 'Vínculo legítimo',
    summary: 'Dirección compartida explicada por un parentesco declarado; las solicitudes se originaron desde dispositivos distintos.',
    entityIds: ['p-rosa', 'a-familiar', 's-2836', 'p-vicente', 's-2820', 'd-rosa', 'd-vic'],
    relationIds: ['rel-r1', 'rel-r2', 'rel-r3', 'rel-v1', 'rel-v2', 'rel-v3', 'rel-fam'],
    evidence: [
      {
        id: 'EV-034', kind: 'context', title: 'Domicilio compartido con vínculo declarado',
        detail: 'Rosa Huamán y Vicente Torres comparten domicilio y declaran ser hermanos en las referencias de ambas solicitudes.',
        source: 'Formulario de solicitud · vínculo declarado', confidence: 99, at: '2026-11-24T09:10',
        relationIds: ['rel-r2', 'rel-v2', 'rel-fam'],
      },
      {
        id: 'EV-035', kind: 'context', title: 'Dispositivos distintos',
        detail: 'Las solicitudes se originaron desde DEV-3F8 y DEV-9Q1, dispositivos diferentes, con 30 horas de separación.',
        source: 'Registro de sesiones', confidence: 96, at: '2026-11-24T09:10',
        relationIds: ['rel-r3', 'rel-v3'],
      },
    ],
    alerts: [
      {
        id: 'AL-870', title: 'Coincidencia contextualizada', severity: 'Baja', detectedAt: '2026-11-24T09:10',
        trigger: 'Domicilio compartido entre dos solicitantes; el vínculo familiar está declarado en ambas solicitudes.',
        relationIds: ['rel-r2', 'rel-v2', 'rel-fam'], evidenceIds: ['EV-034', 'EV-035'],
      },
    ],
    timeline: [
      { at: '2026-11-24T08:30', label: 'S-2836 registrada por Rosa Huamán' },
      { at: '2026-11-24T09:10', label: 'Alerta AL-870 generada y contextualizada' },
      { at: '2026-11-25T14:20', label: 'S-2820 registrada por Vicente Torres' },
    ],
  },
  {
    id: 'R-2827',
    clientIds: ['p-carmen'],
    product: 'Crédito grupal',
    score: 34,
    risk: 'Baja',
    status: 'Descartada',
    pattern: 'Equipo comunal',
    summary: 'El dispositivo coincide con un punto de acceso comunal utilizado por doce personas; no hay conexiones adicionales.',
    entityIds: ['p-carmen', 's-2827', 'd-4k9', 'a-moche', 't-920451'],
    relationIds: ['rel-ca1', 'rel-ca2', 'rel-ca3', 'rel-ca4'],
    evidence: [
      {
        id: 'EV-021', kind: 'context', title: 'Equipo de acceso comunal',
        detail: 'El dispositivo CPA-4K9 es un punto de acceso compartido por doce personas del barrio.',
        source: 'Catálogo de puntos comunales', confidence: 91, at: '2026-11-21T11:30',
        relationIds: ['rel-ca2'],
      },
      {
        id: 'EV-022', kind: 'network', title: 'Sin conexiones adicionales',
        detail: 'No se encontraron teléfonos, domicilios ni patrones temporales coincidentes con otras solicitudes.',
        source: 'Red global · profundidad 2', confidence: 98, at: '2026-11-21T11:30',
        relationIds: [],
      },
    ],
    alerts: [
      {
        id: 'AL-858', title: 'Dispositivo comunal recurrente', severity: 'Baja', detectedAt: '2026-11-21T11:30',
        trigger: 'La solicitud se originó desde un equipo compartido por doce personas.',
        relationIds: ['rel-ca2'], evidenceIds: ['EV-021', 'EV-022'],
      },
    ],
    timeline: [
      { at: '2026-11-20T11:12', label: 'S-2827 registrada por Carmen León' },
      { at: '2026-11-21T11:30', label: 'Alerta AL-858 generada y contextualizada' },
    ],
  },
  {
    id: 'R-2822',
    clientIds: ['p-pedro', 'p-teresa', 'p-tero'],
    product: 'Capital de trabajo',
    score: 79,
    risk: 'Media',
    status: 'Escalada',
    pattern: 'Cadena indirecta',
    summary: 'Una misma referencia personal aparece en la solicitud del caso y en dos solicitudes de terceros vinculados a un mismo empleador.',
    entityIds: ['p-pedro', 's-2822', 'r-julia', 'p-teresa', 's-2819', 'p-tero', 's-2816', 'b-obra'],
    relationIds: ['rel-pd1', 'rel-pd2', 'rel-t1', 'rel-t2', 'rel-t3', 'rel-t4', 'rel-t5', 'rel-t6'],
    evidence: [
      {
        id: 'EV-014', kind: 'network', title: 'Referencia recurrente',
        detail: 'Julia R. Meléndez figura como referencia en S-2822 y también en las solicitudes de terceros S-2819 y S-2816.',
        source: 'Referencias declaradas · historial 60 días', confidence: 83, at: '2026-11-20T15:44',
        relationIds: ['rel-pd2', 'rel-t1', 'rel-t2'],
      },
      {
        id: 'EV-015', kind: 'network', title: 'Vínculo indirecto por empleador',
        detail: 'Los dos terceros que declaran la misma referencia comparten empleador en la planilla registral de Constructora Víctor Larco.',
        source: 'Red global · profundidad 2', confidence: 78, at: '2026-11-20T15:44',
        relationIds: ['rel-t5', 'rel-t6'],
      },
    ],
    alerts: [
      {
        id: 'AL-845', title: 'Referencia recurrente en terceros', severity: 'Media', detectedAt: '2026-11-20T15:44',
        trigger: 'La referencia declarada por Pedro Castañeda aparece en dos solicitudes de terceros con un empleador común.',
        relationIds: ['rel-pd2', 'rel-t1', 'rel-t2', 'rel-t5', 'rel-t6'], evidenceIds: ['EV-014', 'EV-015'],
      },
    ],
    timeline: [
      { at: '2026-11-17T12:40', label: 'S-2816 registrada por Teófilo Quispe' },
      { at: '2026-11-18T10:02', label: 'S-2819 registrada por Teresa Ávalos' },
      { at: '2026-11-19T15:44', label: 'S-2822 registrada por Pedro Castañeda' },
      { at: '2026-11-20T15:44', label: 'Alerta AL-845: referencia recurrente detectada' },
    ],
  },
]

export const baselineScores: Record<string, { score: number; risk: RiskLevel }> = Object.fromEntries(
  seedCases.map((item) => [item.id, { score: item.score, risk: item.risk }]),
)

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

const dateTimeFormatter = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const dateFormatter = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false })

export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso)).replace(/\./g, '')
}

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso)).replace(/\./g, '')
}

export function formatTime(iso: string): string {
  return timeFormatter.format(new Date(iso))
}

// ---------- Pools para la actividad continua de la red ----------

export const generatedNamePool = {
  first: ['Ana', 'José', 'Lucía', 'Miguel', 'Carmen', 'Julio', 'Rosa', 'Félix', 'Marina', 'Óscar', 'Patricia', 'Raúl', 'Silvia', 'Tomás', 'Úrsula', 'Víctor', 'Walter', 'Yolanda'],
  last: ['Alvarado', 'Bermúdez', 'Cabrera', 'Delgado', 'Esquivel', 'Fernández', 'Gálvez', 'Herrera', 'Ibáñez', 'Jiménez', 'Loayza', 'Mendoza', 'Núñez', 'Ocampo', 'Paredes', 'Quiroz', 'Ríos', 'Salazar'],
  occupations: ['Comerciante', 'Vendedora', 'Técnico', 'Agricultor', 'Docente', 'Albañil', 'Operaria', 'Pescador', 'Artesana', 'Transportista'],
  districts: ['Trujillo', 'El Porvenir', 'La Esperanza', 'Víctor Larco', 'Moche', 'Florencia de Mora', 'Huanchaco', 'Laredo'],
  products: ['Capital de trabajo', 'Crédito consumo', 'Crédito negocio', 'Crédito grupal'],
}

export function createDemoCases(): AlertCase[] {
  return structuredClone(seedCases)
}

// ---------- Simulación en vivo del pipeline de agentes ----------

export type SimStepKind =
  | 'ingesta' | 'explorador' | 'analista' | 'verificador' | 'reglas'
  | 'alerta' | 'investigador' | 'auditor' | 'sistema'

export interface SimStep {
  kind: SimStepKind
  at: string
  text: string
  entityIds?: string[]
  relationIds?: string[]
}

export const simulationCaseId = 'R-2844'

export const simulationEntities: Entity[] = [
  ent('p-sofia', 'persona', 'Sofía Q. Ríos', 1050, 940, [
    ['Documento', 'DNI 49••••02'], ['Distrito', 'Trujillo'], ['Ocupación', 'Comerciante'],
  ], [
    ['2026-11-27T19:30', 'Solicitud S-2844 registrada', 'Lote nocturno · Capital de trabajo S/ 10 000'],
  ]),
  ent('s-2844', 'solicitud', 'S-2844', 980, 1000, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 10 000'], ['Estado', 'En evaluación'], ['Registrada', '27 nov 2026 · 19:30'],
  ], [
    ['2026-11-27T19:30', 'Solicitud creada'],
  ]),
  ent('p-mario', 'persona', 'Mario T. Ledesma', 1100, 1030, [
    ['Documento', 'DNI 47••••66'], ['Distrito', 'Trujillo'], ['Ocupación', 'Vendedor'],
  ], [
    ['2026-11-27T19:31', 'Solicitud S-2845 registrada'],
  ]),
  ent('s-2845', 'solicitud', 'S-2845', 1020, 1080, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 9 800'], ['Estado', 'En evaluación'], ['Registrada', '27 nov 2026 · 19:31'],
  ], [
    ['2026-11-27T19:31', 'Solicitud creada'],
  ]),
  ent('p-daniela', 'persona', 'Daniela F. Castro', 1300, 950, [
    ['Documento', 'DNI 48••••27'], ['Distrito', 'Trujillo'], ['Ocupación', 'Comerciante'],
  ], [
    ['2026-11-27T19:33', 'Solicitud S-2846 registrada'],
  ]),
  ent('s-2846', 'solicitud', 'S-2846', 1360, 1020, [
    ['Producto', 'Capital de trabajo'], ['Monto', 'S/ 10 100'], ['Estado', 'En evaluación'], ['Registrada', '27 nov 2026 · 19:33'],
  ], [
    ['2026-11-27T19:33', 'Solicitud creada'],
  ]),
  ent('d-9x4', 'dispositivo', 'DEV-9X4', 1160, 930, [
    ['Tipo', 'Smartphone Android'], ['Primer registro', '25 nov 2026'],
  ], [
    ['2026-11-27T19:30', 'Sesión · S-2844'],
    ['2026-11-27T19:36', 'Sesión · S-2845'],
    ['2026-11-27T19:44', 'Sesión · S-2846'],
  ]),
  ent('t-955112', 'telefono', '955 •• 112', 1230, 1010, [
    ['Operador', 'registro interno'], ['Visto por primera vez', '27 nov 2026'],
  ], [
    ['2026-11-27T19:40', 'Registrado en S-2846 sin ser declarado en S-2845'],
  ]),
]

export const simulationRelations: Relation[] = [
  rel('rel-s1', 'p-sofia', 's-2844', 'solicita', 99, 'Solicitud registrada en el lote nocturno.', '2026-11-27T19:30'),
  rel('rel-s2', 'p-mario', 's-2845', 'solicita', 99, 'Solicitud registrada en el lote nocturno.', '2026-11-27T19:31'),
  rel('rel-s3', 'p-daniela', 's-2846', 'solicita', 99, 'Solicitud registrada en el lote nocturno.', '2026-11-27T19:33'),
  rel('rel-s4', 'p-sofia', 'd-9x4', 'usó dispositivo', 96, 'Sesión de origen de S-2844.', '2026-11-27T19:30'),
  rel('rel-s5', 'p-mario', 'd-9x4', 'usó dispositivo', 96, 'Sesión 19:36 desde el mismo dispositivo.', '2026-11-27T19:36'),
  rel('rel-s6', 'p-daniela', 'd-9x4', 'usó dispositivo', 94, 'Tercera sesión desde el mismo dispositivo en 14 horas.', '2026-11-27T19:44'),
  rel('rel-s7', 'p-daniela', 't-955112', 'contacto', 85, 'Número no declarado en la solicitud S-2846.', '2026-11-27T19:40'),
]

export const simulationSteps: SimStep[] = [
  { kind: 'ingesta', at: '19:30', text: 'Lote nocturno: ingresan tres solicitudes de capital de trabajo (S-2844, S-2845 y S-2846). Los datos se normalizan y se registra su procedencia.', entityIds: ['p-sofia', 's-2844', 'p-mario', 's-2845', 'p-daniela', 's-2846'], relationIds: ['rel-s1', 'rel-s2', 'rel-s3'] },
  { kind: 'explorador', at: '19:38', text: 'El agente explorador consulta la red alrededor de las nuevas solicitudes y localiza sesiones originadas desde un mismo dispositivo.', entityIds: ['d-9x4'], relationIds: ['rel-s4', 'rel-s5'] },
  { kind: 'analista', at: '19:41', text: 'El agente analista detecta un indicador de riesgo: una tercera solicitud también se originó desde DEV-9X4 dentro de una ventana de 14 horas.', entityIds: [], relationIds: ['rel-s6'] },
  { kind: 'ingesta', at: '19:40', text: 'Llega un registro de contacto adicional asociado a una de las solicitantes del lote.', entityIds: ['t-955112'], relationIds: ['rel-s7'] },
  { kind: 'verificador', at: '19:46', text: 'El agente verificador comprueba las fuentes: sesiones confirmadas con confianza 96 % y 94 %; el contacto no aparece declarado (85 %). No se encontró información contradictoria.' },
  { kind: 'reglas', at: '19:48', text: 'El motor evalúa la regla R-04 (contacto compartido no declarado) y la regla R-05 (secuencia temporal). Ambas condiciones se cumplen sobre parámetros v1.3.' },
  { kind: 'analista', at: '19:50', text: 'Indicadores consolidados: recurrencia de dispositivo 3/14 h y montos similares en el lote. Prioridad estimada de investigación: 88/100.' },
  { kind: 'alerta', at: '19:52', text: 'ALERTA AL-910 generada (Alta): dispositivo y contacto compartidos entre tres solicitantes sin vínculo declarado. Se crea el caso R-2844.' },
  { kind: 'investigador', at: '19:55', text: 'El agente investigador organiza el expediente preliminar con las evidencias EV-101 y EV-102 y propone preguntas de revisión para el especialista.' },
  { kind: 'auditor', at: '19:57', text: 'El agente auditor verifica la trazabilidad del flujo: permisos de agentes respetados, parámetros vigentes y registro de acciones completo.' },
  { kind: 'sistema', at: '20:00', text: 'El caso R-2844 queda disponible para el supervisor con sus alertas, evidencia y grafo. La decisión final es humana.' },
]

export function buildSimulationCase(): AlertCase {
  return {
    id: simulationCaseId,
    clientIds: ['p-sofia', 'p-mario', 'p-daniela'],
    product: 'Capital de trabajo',
    score: 88,
    risk: 'Alta',
    status: 'Pendiente',
    pattern: 'Dispositivo compartido (en vivo)',
    summary: 'Detectado en vivo por los agentes: tres solicitudes comparten el dispositivo DEV-9X4 y una de ellas un contacto no declarado.',
    entityIds: simulationEntities.map((entity) => entity.id),
    relationIds: simulationRelations.map((relation) => relation.id),
    evidence: [
      {
        id: 'EV-101', kind: 'network', title: 'Dispositivo recurrente en el lote nuevo',
        detail: 'DEV-9X4 aparece en las sesiones de S-2844, S-2845 y S-2846 dentro de una ventana de 14 horas.',
        source: 'Registro de sesiones · lote 19:30', confidence: 96, at: '2026-11-27T19:52',
        relationIds: ['rel-s4', 'rel-s5', 'rel-s6'],
      },
      {
        id: 'EV-102', kind: 'rule', title: 'Reglas R-04 y R-05 activadas',
        detail: 'Contacto 955 •• 112 registrado sin ser declarado y secuencia de solicitudes del mismo producto en menos de 14 horas.',
        source: 'Motor de reglas · v1.3', confidence: 100, at: '2026-11-27T19:52',
        relationIds: ['rel-s7'],
      },
    ],
    alerts: [
      {
        id: 'AL-910', title: 'Dispositivo y contacto compartidos en el lote nuevo', severity: 'Alta', detectedAt: '2026-11-27T19:52',
        trigger: 'Tres solicitantes sin vínculo declarado compartieron DEV-9X4 en 14 horas; una de ellas registró un contacto no declarado.',
        relationIds: ['rel-s4', 'rel-s5', 'rel-s6', 'rel-s7'], evidenceIds: ['EV-101', 'EV-102'],
      },
    ],
    timeline: [
      { at: '2026-11-27T19:30', label: 'Lote nocturno: S-2844, S-2845 y S-2846 registradas' },
      { at: '2026-11-27T19:41', label: 'Agente analista vincula el dispositivo a las tres solicitudes' },
      { at: '2026-11-27T19:46', label: 'Agente verificador confirma fuentes y confianza' },
      { at: '2026-11-27T19:52', label: 'Alerta AL-910 generada; se crea el caso R-2844' },
      { at: '2026-11-27T19:55', label: 'Agente investigador prepara el expediente preliminar' },
    ],
  }
}