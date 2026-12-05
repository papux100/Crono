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

/**
 * Pesos de las restricciones blandas (penalización por cada ocurrencia).
 *
 * Definiciones para la aptitud:
 * - "Alumnos en común": dos bloques del mismo grupo comparten alumnos salvo que sean de subgrupos
 *   distintos (subgrupo 1 contra subgrupo 2). `bloqueLargo`, `mismaMateriaMismoDia`,
 *   `laboratorioAntesDeClase` y `cambioSalon` se miden por alumno: solo cuentan bloques con alumnos
 *   en común.
 * - Los bloques en salón virtual no participan en `hueco`, `fueraDeTurno`, `cambioSalon` ni
 *   `horarioParejo`: se excluyen de los perfiles de alumno y de los pares seguidos. Sí cuentan en los
 *   choques de grupo y de profesor y en `mismaMateriaMismoDia`.
 */
export interface Pesos {
  // Perfiles de alumno: en un grupo con subgrupos, el perfil A son el grupo completo y el subgrupo A, y
  // el B igual (los subgrupos son mitades fijas). Hueco, fuera de turno, horario parejo, bloque largo,
  // misma materia y cambio de salón se miden en los dos perfiles y se toma el peor por grupo y día (por
  // grupo en la semana, en horario parejo). Sin subgrupos, los dos perfiles son el grupo completo.
  /**
   * Por cada hora que pase de 2 en una racha de horas seguidas de la misma materia (3 h = 1, 4 h = 2),
   * por grupo y día, por perfil de alumno (el peor). Dos bloques seguidos de la misma materia forman
   * una racha; un laboratorio A seguido del B no.
   */
  bloqueLargo: number
  /**
   * Por cada hora vacía en el día de un grupo, por perfil de alumno (el peor): las horas sin clase
   * entre la primera y la última. Un hueco que solo tiene una mitad cuenta. No cuentan las horas
   * bloqueadas por una restricción obligatoria que aplica al grupo (a todos, por semestre o por grupo).
   */
  hueco: number
  /** Clase en una hora que el profesor marcó como "prefiere no". */
  prefiereNo: number
  /** Clase en una restricción preferente (p. ej. hora ISyTE). */
  restriccionPreferente: number
  /**
   * Por grupo y materia con HC y HL: el primer HL de la semana va antes que el primer HC. Por
   * subgrupo: si A y B tienen su laboratorio antes de la clase, cuenta 2.
   */
  laboratorioAntesDeClase: number
  /** Cambio de edificio entre clases seguidas (peso por definir; 0 lo desactiva). */
  cambioEdificio: number
  /**
   * Por cada hora fuera de la franja del turno del grupo (ver `FRANJAS_TURNO`), por perfil de alumno
   * (el peor). Los grupos con turno 'libre' no se penalizan.
   */
  fueraDeTurno: number
  /**
   * Por cada hora que pase de 2 horas de una misma materia en el día, por grupo, sumando todos sus
   * componentes. Por perfil de alumno: se suman las materias del perfil A (bloques del grupo completo +
   * bloques A) y las del B, y se toma el peor. Ejemplos: C de 1 h + T de 1 h no se penaliza; C de 2 h
   * + L de 2 h cobra 2 horas; C de 2 h + L A de 1 h + L B de 1 h cobra 1.
   */
  mismaMateriaMismoDia: number
  /**
   * Por cada par de bloques seguidos (uno termina cuando empieza el otro) del mismo perfil de alumno y
   * salón distinto, por grupo y día (el peor perfil). Una clase del grupo seguida de los dos subgrupos
   * en otras salas cuenta un cambio; un bloque A seguido de uno B no cuenta.
   */
  cambioSalon: number
  /**
   * Por cada hora de un bloque HC o HT en un salón con computadoras. Está permitido (solo HL las exige),
   * pero ocupa una sala que hace falta para los laboratorios.
   */
  salaComputoSinLaboratorio: number
  /**
   * Por cada bloque de más respecto a la partición preferida (ver `particion`), por componente y
   * subgrupo. Ejemplo: 4 h en [2, 1, 1] cuesta 1 bloque extra.
   */
  fragmentacion: number
  /**
   * Por cada hora de diferencia entre la entrada más temprana y la más tardía del grupo en la semana, y
   * lo mismo para la salida, por perfil de alumno (el perfil con más diferencia). La entrada y la salida
   * de cada día salen de los bloques del perfil; los días sin clase del perfil no cuentan.
   */
  horarioParejo: number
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
  /** Probabilidad de mutación por hijo (0 a 1): aplica un movimiento de N1, N2 o N3. */
  mutacion: number
  /** Fracción de hijos que pasan por búsqueda local (0 a 1). Se ignora si tipo es 'genetico'. */
  busquedaLocal: number
  /** Máximo de movimientos evaluados por la búsqueda local LS1 en cada individuo. */
  pasosBusquedaLocal: number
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
  /** El componente HL necesita salón con computadoras. HC y HT nunca las piden. */
  requiereComputo: boolean
  /** Todos los componentes de la materia necesitan salón con proyector. */
  requiereProyector: boolean
  /** Optativa: no se precarga en los grupos; se agrega a mano. `semestre` es el sugerido. */
  optativa?: boolean
}

export type Turno = 'libre' | 'matutino' | 'vespertino'

export interface Grupo {
  id: IdGrupo
  semestre: number
  /** Alumnos proyectados. */
  alumnos: number
  /** Normalmente sale de la clave del grupo (ver `turnoPorClave`). */
  turno: Turno
  salonPreferido?: IdSalon
  /**
   * Materias que cursa el grupo. Se precargan del mapa curricular por semestre
   * (ver `materiasDelSemestre`) y se pueden editar: agregar optativas o materias de otros semestres.
   */
  materias: IdMateria[]
}

/** Número de subgrupos en que se divide un laboratorio. */
export type Subgrupos = 1 | 2

/** Qué profesor imparte un componente de una materia a un grupo. */
export interface Asignacion {
  grupo: IdGrupo
  materia: IdMateria
  componente: Componente
  /**
   * null mientras la coordinación no asigne profesor. La aptitud se salta todas las reglas de profesor
   * (choques, disponibilidad, maxHorasDia, "prefiere no") en las clases con profesor null; así se puede
   * evaluar un horario sin profesores, como datos/horario-real.json.
   */
  profesor: IdProfesor | null
  /**
   * Con 2, el componente se imparte en dos subgrupos (A y B, guardados como 1 y 2), cada uno con
   * `alumnosPorBloque` alumnos y con sus propios bloques. Puede ser cualquier componente, aunque casi
   * siempre es HL. Reglas:
   * - Los dos subgrupos siempre se programan.
   * - Subgrupos fijos (supuesto respaldado por horarios publicados de otras carreras de FIAD, pendiente
   *   de confirmar con la coordinación de ISyTE): el grupo se divide en dos mitades fijas, así que la A
   *   son los mismos alumnos en todas las materias del grupo, y la B también (mientras la A toma el
   *   laboratorio de una materia, la B toma el de otra).
   * - Choque de grupo: un bloque del grupo completo choca con cualquier otro bloque del grupo; uno de la
   *   A choca con la A y con el grupo completo, nunca con la B (de la misma materia o de otra), y al revés.
   * - El profesor no puede dar la A y la B a la vez (`choqueProfesor`), ni dos bloques compartir salón
   *   (`choqueSalon`). Como la asignación tiene un solo profesor, su A y su B van a horas distintas, y el
   *   profesor da las horas del componente dos veces; la A de una materia sí puede ir con la B de otra.
   * En la instancia se divide solo si el grupo completo no cabe en ningún salón que cumpla (ver
   * `subgruposNecesarios`). En el horario publicado, solo donde aparecen los dos subgrupos. Si se omite,
   * vale 1.
   */
  subgrupos?: Subgrupos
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
  /**
   * Materias que puede impartir. Ausente: cualquiera (así siguen funcionando los archivos de antes).
   * Un arreglo, aunque esté vacío, limita a esas materias; vacío no se borra ni equivale a "cualquiera".
   * Solo lo revisan la interfaz y `npm run correr` (`revisarAsignaciones` en `src/lib/asignaciones.ts`);
   * el algoritmo no elige profesores.
   */
  materias?: IdMateria[]
}

export type TipoSalon = 'aula' | 'computo' | 'proyectos'

export interface Salon {
  id: IdSalon
  edificio: string
  tipo: TipoSalon
  /** Alumnos que caben. Se ignora si el salón es virtual. */
  capacidad: number
  /** La capacidad es un valor provisional que falta confirmar con la coordinación. */
  capacidadPorConfirmar?: boolean
  /**
   * Salón virtual (clase en línea). En la aptitud:
   * - no tiene límite de capacidad (se ignora `capacidad`);
   * - no genera choques de salón: varias clases pueden estar en él a la misma hora;
   * - una clase `fija` en salón virtual no cuenta como fuera de horario aunque pase de
   *   `horaInicio`–`horaFin` (p. ej. la clase de 21 a 23 del 931 en el horario real);
   * - sus bloques no participan en huecos, fuera de turno ni cambio de salón (ver `Pesos`).
   * Los choques de grupo y de profesor sí cuentan. El algoritmo no coloca clases nuevas en
   * salones virtuales: solo se usan para clases fijas.
   */
  virtual?: boolean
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
  /**
   * Solo de la interfaz (el algoritmo lo ignora): si una restricción por grupos recibe los grupos
   * nuevos de un turno ("Agregar automáticamente los grupos nuevos de este turno" en Restricciones).
   * - Sin campo: se deduce del turno común de sus grupos (así funcionan los archivos de antes, como las
   *   dos de Actividades ISyTE del sintético). Se llena la primera vez que hace falta (al crear o quitar
   *   un grupo) y se conserva aunque la lista quede vacía. Una lista vacía sin este campo no recibe
   *   grupos nuevos.
   * - Un turno: los grupos nuevos de ese turno entran solos.
   * - null: no recibe grupos nuevos y no se deduce.
   */
  turno?: Turno | null
}

/**
 * Una sesión colocada en el horario: un bloque continuo de `duracion` horas. Un componente (o cada
 * subgrupo) puede tener cualquier número de clases; lo duro es que sus duraciones sumen las horas del
 * componente. El número de bloques se penaliza con `fragmentacion` y los bloques largos con
 * `bloqueLargo`. El algoritmo solo usa las particiones de `particiones`.
 */
export interface Clase {
  id: IdClase
  grupo: IdGrupo
  materia: IdMateria
  componente: Componente
  /**
   * Subgrupo cuando la asignación tiene `subgrupos: 2`: 1 = A, 2 = B (la transcripción dice "Grupo 1" y
   * "Grupo 2"). Se omite si no hay subgrupos.
   */
  subgrupo?: 1 | 2
  /** null = sin profesor: la aptitud no aplica a esta clase las reglas de profesor. */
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
  fueraDeTurno: 10,
  mismaMateriaMismoDia: 5,
  cambioSalon: 2,
  salaComputoSinLaboratorio: 1,
  fragmentacion: 3,
  horarioParejo: 3,
}

export const ALGORITMO_POR_DEFECTO: ParametrosAlgoritmo = {
  tipo: 'memetico',
  poblacion: 80,
  generaciones: 40,
  cruza: 0.8,
  mutacion: 0.5,
  busquedaLocal: 1,
  pasosBusquedaLocal: 200,
  paroSinMejora: 15,
  semilla: null,
  respetarFijas: true,
}

/** Turno según la clave del grupo: tercer dígito 1 = matutino, 2 = vespertino; otro = libre. */
export function turnoPorClave(id: IdGrupo): Turno {
  const digito = id.charAt(2)
  if (digito === '1') return 'matutino'
  if (digito === '2') return 'vespertino'
  return 'libre'
}

/** Materias del mapa curricular que se precargan a un grupo de ese semestre (sin optativas). */
export function materiasDelSemestre(materias: Materia[], semestre: number): IdMateria[] {
  return materias.filter((m) => m.semestre === semestre && !m.optativa).map((m) => m.id)
}

/** Franja de horas [desde, hasta) de cada turno. Fuera de ella se penaliza con `fueraDeTurno`. */
export const FRANJAS_TURNO: Record<Exclude<Turno, 'libre'>, readonly [Hora, Hora]> = {
  matutino: [7, 14],
  vespertino: [14, 21],
}

/** Letra del componente como en el horario publicado: C, L o T. */
export const LETRA_COMPONENTE: Record<Componente, string> = { HC: 'C', HL: 'L', HT: 'T' }

/** Letra del subgrupo: 1 = A, 2 = B; vacía si no hay subgrupo. */
export function letraSubgrupo(subgrupo?: number | null): string {
  return subgrupo === 1 ? 'A' : subgrupo === 2 ? 'B' : ''
}

/**
 * Nombre de una clase o componente, igual en la interfaz, en los mensajes de la aptitud y en la
 * exportación: "931 · Matemáticas Discretas L · A" (sin "· A" si no es subgrupo).
 */
export function nombreClase(grupo: IdGrupo, nombreMateria: string, componente: Componente, subgrupo?: number | null): string {
  const letra = letraSubgrupo(subgrupo)
  return `${grupo} · ${nombreMateria} ${LETRA_COMPONENTE[componente]}${letra ? ` · ${letra}` : ''}`
}

/** Nombre de la materia de un grupo o subgrupo, sin componente: "931 · Matemáticas Discretas · A". */
export function nombreMateriaGrupo(grupo: IdGrupo, nombreMateria: string, subgrupo?: number | null): string {
  const letra = letraSubgrupo(subgrupo)
  return `${grupo} · ${nombreMateria}${letra ? ` · ${letra}` : ''}`
}

/** Alumnos que asisten a un bloque: la mitad (hacia arriba) si es un subgrupo. */
export function alumnosPorBloque(alumnos: number, subgrupos: Subgrupos = 1): number {
  return Math.ceil(alumnos / subgrupos)
}

/**
 * El salón sirve para un bloque del componente con esos alumnos: capacidad suficiente (salvo salón
 * virtual), proyector si la materia lo pide y computadoras solo si es HL y la materia las pide.
 */
export function salonCumple(salon: Salon, materia: Materia, componente: Componente, alumnos: number): boolean {
  if (!salon.virtual && salon.capacidad < alumnos) return false
  if (materia.requiereProyector && !salon.proyector) return false
  if (componente === 'HL' && materia.requiereComputo && !salon.computadoras) return false
  return true
}

/**
 * Regla automática de subgrupos: 1 si el grupo completo cabe en algún salón no virtual que cumpla los
 * requisitos del componente; 2 si solo cabe la mitad; null si ni la mitad cabe (sin solución por
 * capacidad). Los salones virtuales no cuentan porque el algoritmo no coloca clases nuevas en ellos.
 */
export function subgruposNecesarios(
  materia: Materia,
  componente: Componente,
  alumnos: number,
  salones: Salon[],
): Subgrupos | null {
  const fisicos = salones.filter((s) => !s.virtual)
  if (fisicos.some((s) => salonCumple(s, materia, componente, alumnos))) return 1
  if (fisicos.some((s) => salonCumple(s, materia, componente, alumnosPorBloque(alumnos, 2)))) return 2
  return null
}

/** Particiones permitidas por número de horas. La primera de cada lista es la preferida. */
const TABLA_PARTICIONES: Record<number, readonly (readonly number[])[]> = {
  1: [[1]],
  2: [[2], [1, 1]],
  3: [[2, 1], [1, 1, 1]],
  4: [[2, 2], [2, 1, 1]],
  5: [[2, 2, 1], [2, 3]],
}

/**
 * Formas permitidas de repartir en bloques las horas semanales de un componente, la preferida primero.
 * Con más de 5 horas solo hay una: bloques de 2 y uno de 1 si sobra.
 */
export function particiones(horas: number): number[][] {
  if (horas <= 0) return [[]]
  const tabla = TABLA_PARTICIONES[horas]
  if (tabla) return tabla.map((p) => [...p])
  return [[...Array<number>(Math.floor(horas / 2)).fill(2), ...(horas % 2 ? [1] : [])]]
}

/** Partición preferida: 1, 2, 2+1, 2+2 y 2+2+1 (la primera de `particiones`). */
export function particion(horas: number): number[] {
  return particiones(horas)[0]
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
