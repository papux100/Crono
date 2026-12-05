// Qué profesor puede impartir qué materia y quién imparte cada componente (pantallas Profesores y
// Grupos y asignaciones), en funciones puras:
// - `Profesor.materias` ausente = puede impartir cualquier materia; un arreglo, aunque esté vacío,
//   = solo esas;
// - cambiar el profesor de una asignación y de sus clases en el horario;
// - la revisión que se suma a la validación previa (Ejecutar y `npm run correr`);
// - las violaciones duras de profesor de unas clases, tomadas de la evaluación, para el aviso.
//
// Usa rutas relativas (no `@/`) para que Vitest y los scripts de Node la carguen sin alias.

import type { ResultadoAptitud, Violacion } from '../algoritmo/aptitud.ts'
import type { Regla } from '../algoritmo/reglas.ts'
import {
  LETRA_COMPONENTE,
  type Asignacion,
  type Clase,
  type Componente,
  type IdMateria,
  type Materia,
  type Profesor,
  type Proyecto,
} from '../modelo/index.ts'

/** Si el profesor puede impartir la materia: sin lista, cualquiera; con lista (aunque vacía), solo esas. */
export function puedeImpartir(profesor: Pick<Profesor, 'materias'>, materia: IdMateria): boolean {
  return profesor.materias === undefined || profesor.materias.includes(materia)
}

/** Profesores que pueden impartir la materia, en el orden del proyecto. */
export function profesoresPara(proyecto: Proyecto, materia: IdMateria): Profesor[] {
  return proyecto.profesores.filter((p) => puedeImpartir(p, materia))
}

/** Materias que el profesor imparte hoy en alguna asignación, en el orden de `proyecto.materias`. */
export function materiasAsignadas(proyecto: Proyecto, profesor: string): IdMateria[] {
  const suyas = new Set(proyecto.asignaciones.filter((a) => a.profesor === profesor).map((a) => a.materia))
  return proyecto.materias.filter((m) => suyas.has(m.id)).map((m) => m.id)
}

export interface ClaveAsignacion {
  grupo: string
  materia: IdMateria
  componente: Componente
}

const esDe = (x: ClaveAsignacion, clave: ClaveAsignacion) => x.grupo === clave.grupo && x.materia === clave.materia && x.componente === clave.componente

/**
 * Cambia el profesor de una asignación y de todas sus clases en el horario (los dos subgrupos y
 * también las fijas, que conservan día, hora y salón; si no, la evaluación marcaría
 * `claseSinAsignacion` por profesor distinto al asignado). No muta la entrada.
 */
export function cambiarProfesorAsignacion(proyecto: Proyecto, clave: ClaveAsignacion, profesor: string | null): Proyecto {
  return {
    ...proyecto,
    asignaciones: proyecto.asignaciones.map((a) => (esDe(a, clave) ? { ...a, profesor } : a)),
    horario: proyecto.horario.map((c) => (esDe(c, clave) ? { ...c, profesor } : c)),
  }
}

/** Mismo formato que `Hallazgo` de `factibilidad.ts`, con su propia regla. */
export interface HallazgoAsignacion {
  nivel: 'error'
  regla: 'profesorNoImparte'
  grupo: string
  profesor: string
  materia: IdMateria
  componente: Componente
  mensaje: string
}

/** Un error por asignación con un profesor que no puede impartir su materia. */
export function revisarAsignaciones(proyecto: Proyecto): HallazgoAsignacion[] {
  const profesores = new Map(proyecto.profesores.map((p) => [p.id, p]))
  const materias = new Map(proyecto.materias.map((m) => [m.id, m]))
  const hallazgos: HallazgoAsignacion[] = []
  for (const a of proyecto.asignaciones) {
    const profesor = a.profesor ? profesores.get(a.profesor) : undefined
    if (!profesor || puedeImpartir(profesor, a.materia)) continue
    const nombre = materias.get(a.materia)?.nombre ?? a.materia
    hallazgos.push({
      nivel: 'error',
      regla: 'profesorNoImparte',
      grupo: a.grupo,
      profesor: profesor.id,
      materia: a.materia,
      componente: a.componente,
      mensaje: `${a.grupo} · ${nombre} ${LETRA_COMPONENTE[a.componente]}: ${profesor.id} no puede impartir ${nombre}.`,
    })
  }
  return hallazgos
}

export interface FilaAsignacion {
  asignacion: Asignacion
  materia: Materia | undefined
  /** Horas del componente por semana (de un subgrupo si va en subgrupos). */
  horas: number
}

const ORDEN_COMPONENTE: Record<Componente, number> = { HC: 0, HL: 1, HT: 2 }

/** Asignaciones del grupo en el orden de `grupo.materias` y luego C, L, T. */
export function filasDelGrupo(proyecto: Proyecto, grupo: string): FilaAsignacion[] {
  const g = proyecto.grupos.find((x) => x.id === grupo)
  const orden = new Map((g?.materias ?? []).map((m, i) => [m, i]))
  const materias = new Map(proyecto.materias.map((m) => [m.id, m]))
  const horasDe = (m: Materia | undefined, c: Componente) => (m ? (c === 'HC' ? m.hc : c === 'HL' ? m.hl : m.ht) : 0)
  return proyecto.asignaciones
    .filter((a) => a.grupo === grupo)
    .sort(
      (a, b) =>
        (orden.get(a.materia) ?? Infinity) - (orden.get(b.materia) ?? Infinity) ||
        a.materia.localeCompare(b.materia) ||
        ORDEN_COMPONENTE[a.componente] - ORDEN_COMPONENTE[b.componente],
    )
    .map((a) => {
      const materia = materias.get(a.materia)
      return { asignacion: a, materia, horas: horasDe(materia, a.componente) }
    })
}

/** Reglas duras de profesor que puede crear un cambio de profesor. */
export const REGLAS_PROFESOR_DURAS = ['choqueProfesor', 'disponibilidadProfesor', 'maxHorasDia'] as const satisfies readonly Regla[]

/**
 * Violaciones duras de profesor (de la evaluación con detalle del proyecto actual) en que participa
 * alguna de las clases. Las reglas excluidas no cuentan.
 */
export function violacionesProfesorDeClases(resultado: ResultadoAptitud, clases: ReadonlySet<string>, excluidas: readonly Regla[] = []): Violacion[] {
  return resultado.violaciones.filter(
    (v) =>
      (REGLAS_PROFESOR_DURAS as readonly Regla[]).includes(v.regla) && !excluidas.includes(v.regla) && v.clases.some((id) => clases.has(id)),
  )
}

/** Si todas las clases que participan en las violaciones son fijas (volver a ejecutar no las mueve). */
export function soloFijas(violaciones: readonly Violacion[], horario: readonly Clase[]): boolean {
  const fija = new Map(horario.map((c) => [c.id, c.fija]))
  const ids = violaciones.flatMap((v) => v.clases)
  return ids.length > 0 && ids.every((id) => fija.get(id) === true)
}

const claveTexto = (a: ClaveAsignacion) => `${a.grupo}|${a.materia}|${a.componente}`

/**
 * Si el profesor o los subgrupos de alguna asignación cambiaron respecto a la copia al abrir (también
 * si se agregó o quitó una). `subgrupos` ausente vale 1.
 */
export function asignacionesModificadas(actuales: readonly Asignacion[], alAbrir: readonly Asignacion[]): boolean {
  if (actuales.length !== alAbrir.length) return true
  const previas = new Map(alAbrir.map((a) => [claveTexto(a), a]))
  return actuales.some((a) => {
    const p = previas.get(claveTexto(a))
    return !p || p.profesor !== a.profesor || (p.subgrupos ?? 1) !== (a.subgrupos ?? 1)
  })
}
