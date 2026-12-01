// Catálogo de reglas de la aptitud: claves, tipo y nombre legible.
// Las claves de las reglas blandas son las mismas de `Pesos`.

import type { Pesos } from '../modelo/index.ts'

/** Reglas duras. Cada una se cuenta en horas en violación. */
export const REGLAS_DURAS = [
  'fueraDeHorario',
  'restriccionObligatoria',
  'horasSinCubrir',
  'claseSinAsignacion',
  'choqueGrupo',
  'choqueProfesor',
  'choqueSalon',
  'salonOcupado',
  'disponibilidadProfesor',
  'maxHorasDia',
  'capacidad',
  'computadoras',
  'proyector',
] as const

export type ReglaDura = (typeof REGLAS_DURAS)[number]
export type ReglaBlanda = keyof Pesos

/** Reglas blandas, en el orden en que se reportan. Su peso sale de `configuracion.pesos`. */
export const REGLAS_BLANDAS: readonly ReglaBlanda[] = [
  'bloqueLargo',
  'hueco',
  'fueraDeTurno',
  'mismaMateriaMismoDia',
  'cambioSalon',
  'cambioEdificio',
  'prefiereNo',
  'restriccionPreferente',
  'laboratorioAntesDeClase',
  'salaComputoSinLaboratorio',
  'fragmentacion',
  'horarioParejo',
]

export type Regla = ReglaDura | ReglaBlanda

/** Todas las reglas: primero las duras y luego las blandas. */
export const REGLAS: readonly Regla[] = [...REGLAS_DURAS, ...REGLAS_BLANDAS]

const DURAS = new Set<string>(REGLAS_DURAS)

export function esDura(regla: Regla): regla is ReglaDura {
  return DURAS.has(regla)
}

export function esRegla(texto: string): texto is Regla {
  return (REGLAS as readonly string[]).includes(texto)
}

/** Nombre corto para la interfaz y el artículo. */
export const NOMBRES_REGLAS: Record<Regla, string> = {
  fueraDeHorario: 'Fuera del horario',
  restriccionObligatoria: 'Restricción obligatoria',
  horasSinCubrir: 'Horas sin cubrir o de más',
  claseSinAsignacion: 'Clase sin asignación',
  choqueGrupo: 'Choque de grupo',
  choqueProfesor: 'Choque de profesor',
  choqueSalon: 'Choque de salón',
  salonOcupado: 'Salón ocupado por otro programa',
  disponibilidadProfesor: 'Profesor no disponible',
  maxHorasDia: 'Máximo de horas por día del profesor',
  capacidad: 'Capacidad del salón',
  computadoras: 'Laboratorio sin computadoras',
  proyector: 'Salón sin proyector',
  bloqueLargo: 'Bloque de más de 2 h',
  hueco: 'Hueco',
  fueraDeTurno: 'Fuera de turno',
  mismaMateriaMismoDia: 'Misma materia el mismo día',
  cambioSalon: 'Cambio de salón',
  cambioEdificio: 'Cambio de edificio',
  prefiereNo: 'Profesor "prefiere no"',
  restriccionPreferente: 'Restricción preferente',
  laboratorioAntesDeClase: 'Laboratorio antes que la clase',
  salaComputoSinLaboratorio: 'HC o HT en sala de cómputo',
  fragmentacion: 'Fragmentación',
  horarioParejo: 'Horario parejo',
}

/** Reglas de profesor: no aplican a las clases con `profesor: null`. */
export const REGLAS_PROFESOR = ['choqueProfesor', 'disponibilidadProfesor', 'maxHorasDia', 'prefiereNo'] as const satisfies readonly Regla[]

/**
 * Reglas que se excluyen al evaluar el horario publicado (datos/horario-real.json) o al compararlo:
 * no tiene profesores y faltan subgrupos de laboratorio que no se publicaron.
 */
export const EXCLUIR_HORARIO_PUBLICADO: readonly Regla[] = [...REGLAS_PROFESOR, 'horasSinCubrir']

/** Por qué se excluyen esas reglas, para mostrarlo junto a la evaluación. */
export const NOTA_HORARIO_PUBLICADO =
  'El horario publicado no trae profesores, así que las reglas de profesor no se pueden medir. ' +
  'Tampoco cuenta "horas sin cubrir": de 10 laboratorios solo se publicó un subgrupo (faltan 20 horas-salón), ' +
  'y eso es falta de datos, no un error del horario.'
