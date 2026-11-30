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
