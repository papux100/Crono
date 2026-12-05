// Edición de la disponibilidad de un profesor (pantalla Profesores), en funciones puras:
// - aplicar un pincel (No disponible, Prefiere no o Borrar) a una lista de casillas;
// - armar las casillas de una columna, una fila o un rectángulo dentro del horario configurado;
// - tomar de la evaluación las violaciones de disponibilidad y máximo de horas de un profesor, para
//   que el aviso de la pantalla coincida con la pantalla Evaluación;
// - saber si la disponibilidad (o las materias que puede impartir) cambió respecto a la copia tomada
//   al abrir el proyecto.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { ResultadoAptitud, Violacion } from '../algoritmo/aptitud.ts'
import type { Regla } from '../algoritmo/reglas.ts'
import { DIAS, type Casilla, type Dia, type Profesor } from '../modelo/index.ts'

export type Pincel = 'ocupado' | 'prefiereNo' | 'borrar'

export interface Disponibilidad {
  ocupado: Casilla[]
  prefiereNo: Casilla[]
}

const clave = ([dia, hora]: Casilla) => `${dia}:${hora}`

function ordenar(casillas: Iterable<Casilla>): Casilla[] {
  const unicas = new Map<string, Casilla>()
  for (const c of casillas) unicas.set(clave(c), [c[0], c[1]])
  return [...unicas.values()].sort((a, b) => DIAS.indexOf(a[0]) - DIAS.indexOf(b[0]) || a[1] - b[1])
}

/**
 * Aplica un pincel a las casillas. `ocupado` y `prefiereNo` se excluyen: pintar No disponible quita
 * la casilla de Prefiere no y al revés; Borrar la quita de las dos. Devuelve listas nuevas, sin
 * duplicados y ordenadas por día y hora (no muta la entrada).
 */
export function aplicarPincel(disp: Disponibilidad, pincel: Pincel, casillas: readonly Casilla[]): Disponibilidad {
  const pintadas = new Set(casillas.map(clave))
  const sinPintadas = (lista: readonly Casilla[]) => lista.filter((c) => !pintadas.has(clave(c)))
  const ocupado = sinPintadas(disp.ocupado)
  const prefiereNo = sinPintadas(disp.prefiereNo)
  if (pincel === 'ocupado') ocupado.push(...casillas)
  if (pincel === 'prefiereNo') prefiereNo.push(...casillas)
  return { ocupado: ordenar(ocupado), prefiereNo: ordenar(prefiereNo) }
}

/** Todas las horas de un día dentro del horario (clic en el encabezado del día). */
export function casillasColumna(dia: Dia, horaInicio: number, horaFin: number): Casilla[] {
  const casillas: Casilla[] = []
  for (let h = horaInicio; h < horaFin; h++) casillas.push([dia, h])
  return casillas
}

/** Una hora en todos los días activos (clic en la etiqueta de la hora). */
export function casillasFila(dias: readonly Dia[], hora: number): Casilla[] {
  return dias.map((d): Casilla => [d, hora])
}

/**
 * Rectángulo entre dos casillas, en cualquier dirección (arrastre). Los días van en el orden de
 * `dias` y las horas se recortan al horario configurado.
 */
export function casillasRectangulo(dias: readonly Dia[], horaInicio: number, horaFin: number, desde: Casilla, hasta: Casilla): Casilla[] {
  const i = dias.indexOf(desde[0])
  const j = dias.indexOf(hasta[0])
  if (i < 0 || j < 0) return []
  const h0 = Math.max(horaInicio, Math.min(desde[1], hasta[1]))
  const h1 = Math.min(horaFin - 1, Math.max(desde[1], hasta[1]))
  const casillas: Casilla[] = []
  for (let d = Math.min(i, j); d <= Math.max(i, j); d++) for (let h = h0; h <= h1; h++) casillas.push([dias[d], h])
  return casillas
}

/** Reglas de profesor que avisa la pantalla Profesores. */
export const REGLAS_AVISO_PROFESOR = ['disponibilidadProfesor', 'maxHorasDia'] as const satisfies readonly Regla[]
export type ReglaAvisoProfesor = (typeof REGLAS_AVISO_PROFESOR)[number]

/**
 * Violaciones de disponibilidad y de máximo de horas por día de un profesor, tomadas de la
 * evaluación con detalle (la misma de la pantalla Evaluación). Las reglas excluidas no cuentan.
 */
export function violacionesDelProfesor(resultado: ResultadoAptitud, profesor: string, excluidas: readonly Regla[] = []): Violacion[] {
  return resultado.violaciones.filter(
    (v) => v.profesor === profesor && (REGLAS_AVISO_PROFESOR as readonly Regla[]).includes(v.regla) && !excluidas.includes(v.regla),
  )
}

export interface ResumenAviso {
  regla: ReglaAvisoProfesor
  /** Horas en violación (suma de las cantidades). */
  horas: number
  /** Clases distintas que participan. */
  clases: number
  /** Días con violación (para maxHorasDia, uno por violación). */
  dias: number
}

/** Una entrada por regla con violaciones, en el orden de `REGLAS_AVISO_PROFESOR`. */
export function resumenAviso(violaciones: readonly Violacion[]): ResumenAviso[] {
  return REGLAS_AVISO_PROFESOR.flatMap((regla) => {
    const deRegla = violaciones.filter((v) => v.regla === regla)
    if (!deRegla.length) return []
    return [
      {
        regla,
        horas: deRegla.reduce((s, v) => s + v.cantidad, 0),
        clases: new Set(deRegla.flatMap((v) => v.clases)).size,
        dias: new Set(deRegla.map((v) => v.dia)).size,
      },
    ]
  })
}

function mismasCasillas(a: readonly Casilla[], b: readonly Casilla[]): boolean {
  const sa = new Set(a.map(clave))
  const sb = new Set(b.map(clave))
  return sa.size === sb.size && [...sa].every((k) => sb.has(k))
}

/** Materias que puede impartir iguales: ausente solo es igual a ausente; los arreglos, como conjuntos. */
function mismasMaterias(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b
  const sb = new Set(b)
  return new Set(a).size === sb.size && a.every((m) => sb.has(m))
}

/**
 * Datos de un profesor que se editan en Profesores iguales a los de otro: nombre, disponibilidad
 * (`ocupado`, `prefiereNo`, `maxHorasDia`) y materias que puede impartir, sin importar el orden.
 */
export function mismosDatosProfesor(a: Profesor, b: Profesor): boolean {
  return (
    (a.nombre ?? '') === (b.nombre ?? '') &&
    (a.maxHorasDia ?? null) === (b.maxHorasDia ?? null) &&
    mismasCasillas(a.ocupado, b.ocupado) &&
    mismasCasillas(a.prefiereNo, b.prefiereNo) &&
    mismasMaterias(a.materias, b.materias)
  )
}

/** Si la disponibilidad de algún profesor cambió respecto a la copia al abrir (también si se agregó o quitó uno). */
export function disponibilidadModificada(actuales: readonly Profesor[], alAbrir: readonly Profesor[]): boolean {
  if (actuales.length !== alAbrir.length) return true
  const previos = new Map(alAbrir.map((p) => [p.id, p]))
  return actuales.some((p) => {
    const previo = previos.get(p.id)
    return !previo || !mismosDatosProfesor(p, previo)
  })
}
