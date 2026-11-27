// Modelo de datos de CRONO.
// Contrato único entre la interfaz, el store, el archivo JSON guardado y el algoritmo.
// Solo tipos y constantes puras: no importa React, DOM ni nada del navegador.

// ---------------------------------------------------------------------------
// Tipos básicos
// ---------------------------------------------------------------------------

export type Dia = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab'

/** Orden canónico de los días de la semana. */
export const DIAS: readonly Dia[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab']

/** Hora del día en formato de 24 h (7 = 7:00, 13 = 13:00). */
export type Hora = number

/** Casilla de 1 hora: [día, hora de inicio]. [`'jue'`, 12] es jueves de 12:00 a 13:00. */
export type Casilla = [Dia, Hora]

/** Componente de una materia según el mapa curricular. */
export type Componente = 'HC' | 'HL' | 'HT'

// Identificadores (alias para legibilidad; todos son cadenas).
export type IdMateria = string
export type IdGrupo = string // p. ej. "931"
export type IdProfesor = string // p. ej. "P01"; nunca el nombre real
export type IdSalon = string // p. ej. "E45-201", "Sala A"
export type IdRestriccion = string
export type IdClase = string

// ---------------------------------------------------------------------------
// Entidades
// ---------------------------------------------------------------------------

/** Pesos de las restricciones blandas (penalización por cada ocurrencia). */
export interface Pesos {
  /** Bloque de más de 2 horas seguidas de una materia. */
  bloqueLargo: number
  /** Hueco en el horario de un grupo. */
  hueco: number
  /** Clase en una hora que el profesor marcó como "prefiere no". */
  prefiereNo: number
  /** Clase en una restricción preferente (p. ej. hora ISyTE). */
  restriccionPreferente: number
  /** Laboratorio antes que la clase en la semana. */
  laboratorioAntesDeClase: number
  /** Cambio de edificio entre clases seguidas (peso por definir; 0 lo desactiva). */
  cambioEdificio: number
}

export type FormatoExportacion = 'xlsx' | 'csv'

/** 'memetico' = AG + búsqueda local; 'genetico' = AG puro (para comparar en experimentos). */
export type TipoAlgoritmo = 'memetico' | 'genetico'

export interface ParametrosAlgoritmo {
  tipo: TipoAlgoritmo
  /** Tamaño de la población. */
  poblacion: number
  /** Máximo de generaciones. */
  generaciones: number
  /** Probabilidad de cruza (0 a 1). */
  cruza: number
  /** Probabilidad de mutación (0 a 1). */
  mutacion: number
  /** Fracción de hijos que pasan por búsqueda local (0 a 1). Se ignora si tipo es 'genetico'. */
  busquedaLocal: number
  /** Se detiene tras este número de generaciones sin mejorar la mejor aptitud. */
  paroSinMejora: number
  /** Semilla del generador aleatorio; null = aleatoria en cada corrida. */
  semilla: number | null
  /** Si es true, las clases con `fija` no se mueven (modo reparar). */
  respetarFijas: boolean
}

export interface Configuracion {
  /** Días activos de la semana. */
  dias: Dia[]
  /** Primera hora de clase (7 por defecto). */
  horaInicio: Hora
  /** Hora de cierre, exclusiva: con 21 la última clase termina a las 21:00. */
  horaFin: Hora
  /** Periodo escolar, p. ej. "2026-2". */
  periodo: string
  /** Carrera, p. ej. "ISyTE". */
  carrera: string
  pesos: Pesos
  formatoExportacion: FormatoExportacion
  algoritmo: ParametrosAlgoritmo
}

export interface Materia {
  id: IdMateria
  nombre: string
  semestre: number
  /** Horas de clase por semana. */
  hc: number
  /** Horas de laboratorio por semana. */
  hl: number
  /** Horas de taller por semana. */
  ht: number
  requiereComputo: boolean
  requiereProyector: boolean
}

export type Turno = 'libre' | 'matutino' | 'vespertino'

export interface Grupo {
  id: IdGrupo
  semestre: number
  /** Alumnos proyectados. */
  alumnos: number
  turno: Turno
  salonPreferido?: IdSalon
}

/** Qué profesor imparte un componente de una materia a un grupo. */
export interface Asignacion {
  grupo: IdGrupo
  materia: IdMateria
  componente: Componente
  /** null mientras la coordinación no asigne profesor. */
  profesor: IdProfesor | null
}

export interface Profesor {
  /** Código del profesor (P01, P02...). */
  id: IdProfesor
  nombre?: string
  maxHorasDia?: number
  /** Casillas en las que no está disponible (restricción dura). */
  ocupado: Casilla[]
  /** Casillas que prefiere no dar clase (restricción blanda). */
  prefiereNo: Casilla[]
}

export type TipoSalon = 'aula' | 'computo' | 'proyectos'

export interface Salon {
  id: IdSalon
  edificio: string
  tipo: TipoSalon
  capacidad: number
  computadoras: boolean
  proyector: boolean
  /** Casillas ocupadas por otros programas (salones compartidos). */
  ocupado: Casilla[]
}

export type TipoRestriccion = 'obligatoria' | 'preferente'

export type AplicaA =
  | { tipo: 'todos' }
  | { tipo: 'semestres'; ids: number[] }
  | { tipo: 'grupos'; ids: IdGrupo[] }
  | { tipo: 'profesores'; ids: IdProfesor[] }
  | { tipo: 'salones'; ids: IdSalon[] }

/** Franja bloqueada (p. ej. hora universitaria) en los días indicados, de `desde` a `hasta` (exclusiva). */
export interface Restriccion {
  id: IdRestriccion
  nombre: string
  dias: Dia[]
  desde: Hora
  hasta: Hora
  tipo: TipoRestriccion
  aplicaA: AplicaA
}

/** Una sesión colocada en el horario: un bloque continuo de `duracion` horas. */
export interface Clase {
  id: IdClase
  grupo: IdGrupo
  materia: IdMateria
  componente: Componente
  profesor: IdProfesor | null
  salon: IdSalon
  dia: Dia
  /** Hora de inicio. */
  hora: Hora
  /** Duración en horas. */
  duracion: number
  /** Colocada a mano: el algoritmo nunca la mueve. */
  fija: boolean
}

// ---------------------------------------------------------------------------
// Proyecto (forma del JSON guardado)
// ---------------------------------------------------------------------------

export interface Proyecto {
  configuracion: Configuracion
  materias: Materia[]
  grupos: Grupo[]
  asignaciones: Asignacion[]
  profesores: Profesor[]
  salones: Salon[]
  restricciones: Restriccion[]
  horario: Clase[]
}

// Valores por defecto (docs/contexto.md, secciones 3 y 5).
export const PESOS_POR_DEFECTO: Pesos = {
  bloqueLargo: 50,
  hueco: 10,
  prefiereNo: 5,
  restriccionPreferente: 5,
  laboratorioAntesDeClase: 3,
  cambioEdificio: 0,
}

export const ALGORITMO_POR_DEFECTO: ParametrosAlgoritmo = {
  tipo: 'memetico',
  poblacion: 80,
  generaciones: 300,
  cruza: 0.8,
  mutacion: 0.15,
  busquedaLocal: 0.25,
  paroSinMejora: 50,
  semilla: null,
  respetarFijas: true,
}

/** Proyecto vacío con la configuración por defecto. */
export function proyectoVacio(): Proyecto {
  return {
    configuracion: {
      dias: ['lun', 'mar', 'mie', 'jue', 'vie'],
      horaInicio: 7,
      horaFin: 21,
      periodo: '2026-2',
      carrera: 'ISyTE',
      pesos: { ...PESOS_POR_DEFECTO },
      formatoExportacion: 'xlsx',
      algoritmo: { ...ALGORITMO_POR_DEFECTO },
    },
    materias: [],
    grupos: [],
    asignaciones: [],
    profesores: [],
    salones: [],
    restricciones: [],
    horario: [],
  }
}
