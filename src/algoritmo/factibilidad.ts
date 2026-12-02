// Validación de factibilidad previa: revisiones rápidas, antes de correr el algoritmo, de condiciones
// necesarias (no suficientes) para que exista un horario sin violaciones duras.
//
// Horas de una asignación (las que debe ocupar el grupo y, si tiene profesor, el profesor):
// - Con profesor, un componente en subgrupos cuenta sus horas dos veces: el mismo profesor no puede
//   dar la A y la B a la vez, así que van en casillas distintas (un L de 2 h dividido son 4 h).
// - Sin profesor, la A y la B pueden ir a la misma hora (solo el grupo tiene la excepción): cuenta una
//   vez, la del subgrupo al que más le falte.
// - Las horas ya cubiertas por clases fijas no cuentan.
//
// Disponibilidad por grupo: para cada subconjunto S de los profesores de un grupo, las horas que dan
// los profesores de S en ese grupo deben caber en las casillas en que al menos uno de ellos está
// libre y el grupo no está bloqueado. Es la condición de Hall de un emparejamiento entre horas de
// clase y casillas. Revisar solo el total no basta: cinco profesores vespertinos pueden no alcanzar
// aunque un sexto esté libre en la mañana.
// - Casillas de un subconjunto, por día: las libres de alguno de sus profesores, sin pasar de la suma
//   de sus `maxHorasDia`.
// - Las asignaciones sin profesor cuentan como un profesor disponible en todo el horario del grupo.
//
// Disponibilidad por profesor: sus horas en todos sus grupos deben caber en sus casillas libres
// (horario permitido, sin `ocupado` ni restricciones obligatorias para todos o para él), sin pasar de
// `maxHorasDia` por día.
//
// En las dos: error si las horas no caben; aviso si caben con menos de MARGEN_DISPONIBILIDAD.

import { alumnosPorBloque, nombreClase, salonCumple, type Asignacion, type Proyecto } from '../modelo/index.ts'
import { COMPONENTES, N_DIAS, bits, prepararIndice, type Indice } from './indice.ts'

/** Holgura mínima: las casillas deben ser al menos (1 + margen) × las horas. */
export const MARGEN_DISPONIBILIDAD = 0.2
const MAX_PROFESORES_SUBCONJUNTOS = 14

export type Nivel = 'ok' | 'aviso' | 'error'

export interface RevisionGrupo {
  grupo: string
  nivel: Nivel
  /** Horas de clase que debe ocupar el grupo (ver el encabezado: subgrupos con profesor cuentan doble). */
  horasGrupo: number
  /** Subconjunto más justo (menor proporción de casillas entre horas). */
  profesores: string[]
  horas: number
  casillas: number
  /** (casillas - horas) / horas. */
  margen: number
  mensaje: string
}

export interface RevisionProfesor {
  profesor: string
  nivel: Nivel
  /** Horas que da en todos sus grupos, con los subgrupos por separado. */
  horas: number
  casillas: number
  margen: number
  mensaje: string
}

export interface Hallazgo {
  nivel: 'error' | 'aviso'
  regla: 'disponibilidadGrupo' | 'disponibilidadProfesor' | 'salonQueCumpla' | 'sinProfesor'
  grupo?: string
  profesor?: string
  mensaje: string
}

const SIN_PROFESOR = '(sin profesor)'

function lista(ids: string[]): string {
  return ids.length <= 1 ? ids.join('') : `${ids.slice(0, -1).join(', ')} y ${ids[ids.length - 1]}`
}

const nivelDe = (horas: number, casillas: number): Nivel =>
  casillas < horas ? 'error' : horas > 0 && (casillas - horas) / horas < MARGEN_DISPONIBILIDAD ? 'aviso' : 'ok'

/** Bloqueos obligatorios por profesor: `ocupado` y restricciones de profesor. [p * 6 + día] */
function bloqueosProfesor(ix: Indice): Int32Array {
  const bloqueado = Int32Array.from(ix.profOcupado)
  for (const r of ix.restricciones) {
    if (!r.obligatoria || r.modo !== 2) continue
    for (let p = 0; p < ix.nProfesores; p++) {
      if (!r.aplicaProfesor[p]) continue
      for (let d = 0; d < N_DIAS; d++) bloqueado[p * N_DIAS + d] |= r.mascara[d]
    }
  }
  return bloqueado
}

/** Horas por programar de una asignación (ver el encabezado), sin las cubiertas por clases fijas. */
function horasAsignacion(proyecto: Proyecto, a: Asignacion, fijas: Map<string, number>): number {
  const materia = proyecto.materias.find((m) => m.id === a.materia)
  if (!materia) return 0
  const horas = materia[a.componente === 'HC' ? 'hc' : a.componente === 'HL' ? 'hl' : 'ht']
  const subs = (a.subgrupos ?? 1) === 2 ? [1, 2] : [0]
  const faltan = subs.map((s) => Math.max(0, horas - (fijas.get(`${a.grupo}|${a.materia}|${a.componente}|${s}`) ?? 0)))
  return a.profesor !== null ? faltan.reduce((s, h) => s + h, 0) : Math.max(...faltan)
}

function horasFijas(proyecto: Proyecto): Map<string, number> {
  const fijas = new Map<string, number>()
  for (const c of proyecto.horario) {
    if (!c.fija) continue
    const k = `${c.grupo}|${c.materia}|${c.componente}|${c.subgrupo ?? 0}`
    fijas.set(k, (fijas.get(k) ?? 0) + c.duracion)
  }
  return fijas
}

/** Revisión de disponibilidad de cada grupo (ver el encabezado). */
export function revisarDisponibilidadGrupos(proyecto: Proyecto): RevisionGrupo[] {
  const ix = prepararIndice(proyecto)
  const profBloqueado = bloqueosProfesor(ix)
  const fijas = horasFijas(proyecto)

  return proyecto.grupos.map((grupo, g) => {
    // Horas de cada profesor en el grupo.
    const horasDe = new Map<string, number>()
    for (const a of proyecto.asignaciones) {
      if (a.grupo !== grupo.id) continue
      const horas = horasAsignacion(proyecto, a, fijas)
      if (horas <= 0) continue
      const id = a.profesor ?? SIN_PROFESOR
      horasDe.set(id, (horasDe.get(id) ?? 0) + horas)
    }
    const ids = [...horasDe.keys()].sort()
    const horasGrupo = [...horasDe.values()].reduce((s, h) => s + h, 0)

    // Casillas libres por profesor y día, dentro del horario del grupo.
    const libre: Int32Array[] = []
    const max: number[] = []
    for (const id of ids) {
      const dias = new Int32Array(N_DIAS)
      const p = ix.profesorIdx.get(id)
      for (let d = 0; d < N_DIAS; d++) {
        const permitido = ix.horarioDia[d] & ~ix.grupoBloqueado[g * N_DIAS + d]
        dias[d] = p === undefined ? permitido : permitido & ~profBloqueado[p * N_DIAS + d]
      }
      libre.push(dias)
      max.push(p === undefined ? 24 : ix.profMaxHorasDia[p] || 24)
    }

    // Subconjunto más justo. Con demasiados profesores solo se revisan los individuales y el total.
    const n = ids.length
    const subconjuntos: number[] = []
    if (n <= MAX_PROFESORES_SUBCONJUNTOS) for (let s = 1; s < 1 << n; s++) subconjuntos.push(s)
    else subconjuntos.push(...ids.map((_, i) => 1 << i), (1 << n) - 1)

    let peor = { s: 0, horas: 0, casillas: 0, proporcion: Infinity }
    for (const s of subconjuntos) {
      let horas = 0
      for (let i = 0; i < n; i++) if (s & (1 << i)) horas += horasDe.get(ids[i])!
      let casillas = 0
      for (let d = 0; d < N_DIAS; d++) {
        let union = 0
        let tope = 0
        for (let i = 0; i < n; i++) {
          if (!(s & (1 << i))) continue
          union |= libre[i][d]
          tope += max[i]
        }
        casillas += Math.min(bits(union), tope)
      }
      const proporcion = casillas / horas
      if (proporcion < peor.proporcion || (proporcion === peor.proporcion && horas > peor.horas)) {
        peor = { s, horas, casillas, proporcion }
      }
    }

    const profesores = ids.filter((_, i) => peor.s & (1 << i))
    const margen = peor.horas ? (peor.casillas - peor.horas) / peor.horas : Infinity
    const nivel = nivelDe(peor.horas, peor.casillas)
    const quienes = profesores.length === n && n > 1 ? `todos sus profesores (${lista(profesores)})` : lista(profesores)
    const pct = `${Math.round(margen * 100)}%`
    const mensaje =
      n === 0
        ? `${grupo.id}: sin asignaciones por programar.`
        : nivel === 'error'
          ? `${grupo.id}: ${peor.horas} h de clase con ${quienes}, que juntos solo tienen ${peor.casillas} casillas libres para el grupo. Faltan ${peor.horas - peor.casillas} h: habrá choques sin importar el algoritmo.`
          : nivel === 'aviso'
            ? `${grupo.id}: ${peor.horas} h de clase con ${quienes} y ${peor.casillas} casillas libres; margen de ${pct}, menos del ${MARGEN_DISPONIBILIDAD * 100}% recomendado.`
            : `${grupo.id}: ${horasGrupo} h de clase; el caso más justo es ${quienes}, con ${peor.horas} h en ${peor.casillas} casillas (margen de ${pct}).`
    return { grupo: grupo.id, nivel, horasGrupo, profesores, horas: peor.horas, casillas: peor.casillas, margen, mensaje }
  })
}

/** Revisión de disponibilidad de cada profesor en todos sus grupos (ver el encabezado). */
export function revisarDisponibilidadProfesores(proyecto: Proyecto): RevisionProfesor[] {
  const ix = prepararIndice(proyecto)
  const profBloqueado = bloqueosProfesor(ix)
  const fijas = horasFijas(proyecto)
  // Restricciones obligatorias para todos: nadie da clase ahí.
  const todos = new Int32Array(N_DIAS)
  for (const r of ix.restricciones) if (r.obligatoria && r.modo === 0) for (let d = 0; d < N_DIAS; d++) todos[d] |= r.mascara[d]

  return proyecto.profesores.map((profesor, p) => {
    const horas = proyecto.asignaciones
      .filter((a) => a.profesor === profesor.id)
      .reduce((s, a) => s + horasAsignacion(proyecto, a, fijas), 0)
    const max = ix.profMaxHorasDia[p] || 24
    let casillas = 0
    for (let d = 0; d < N_DIAS; d++) casillas += Math.min(bits(ix.horarioDia[d] & ~todos[d] & ~profBloqueado[p * N_DIAS + d]), max)
    const nivel = nivelDe(horas, casillas)
    const margen = horas ? (casillas - horas) / horas : Infinity
    const mensaje =
      nivel === 'error'
        ? `${profesor.id}: ${horas} h de clase (los subgrupos por separado) y solo ${casillas} casillas libres. Faltan ${horas - casillas} h.`
        : `${profesor.id}: ${horas} h de clase en ${casillas} casillas libres (margen de ${Math.round(margen * 100)}%${nivel === 'aviso' ? `, menos del ${MARGEN_DISPONIBILIDAD * 100}% recomendado` : ''}).`
    return { profesor: profesor.id, nivel, horas, casillas, margen, mensaje }
  })
}

/**
 * Validación previa a correr el algoritmo. Los errores hacen imposible un horario sin violaciones
 * duras; los avisos no lo impiden. Es una condición necesaria, no suficiente.
 */
export function validarFactibilidad(proyecto: Proyecto): Hallazgo[] {
  const hallazgos: Hallazgo[] = []
  for (const r of revisarDisponibilidadGrupos(proyecto)) {
    if (r.nivel !== 'ok') hallazgos.push({ nivel: r.nivel, regla: 'disponibilidadGrupo', grupo: r.grupo, mensaje: r.mensaje })
  }
  for (const r of revisarDisponibilidadProfesores(proyecto)) {
    if (r.nivel !== 'ok') hallazgos.push({ nivel: r.nivel, regla: 'disponibilidadProfesor', profesor: r.profesor, mensaje: r.mensaje })
  }

  // Cada asignación tiene al menos un salón físico que cumple capacidad y equipo.
  const salones = proyecto.salones.filter((s) => !s.virtual)
  for (const a of proyecto.asignaciones) {
    const grupo = proyecto.grupos.find((g) => g.id === a.grupo)
    const materia = proyecto.materias.find((m) => m.id === a.materia)
    if (!grupo || !materia || !COMPONENTES.includes(a.componente)) continue
    const alumnos = alumnosPorBloque(grupo.alumnos, a.subgrupos ?? 1)
    if (!salones.some((s) => salonCumple(s, materia, a.componente, alumnos))) {
      hallazgos.push({
        nivel: 'error',
        regla: 'salonQueCumpla',
        grupo: a.grupo,
        mensaje: `${nombreClase(a.grupo, materia.nombre, a.componente)}: ningún salón cumple capacidad (${alumnos} alumnos) y equipo.`,
      })
    }
  }

  const sinProfesor = proyecto.asignaciones.filter((a) => a.profesor === null).length
  if (sinProfesor > 0) {
    hallazgos.push({
      nivel: 'aviso',
      regla: 'sinProfesor',
      mensaje: `${sinProfesor} componentes sin profesor: se programan sin las reglas de profesor.`,
    })
  }
  return hallazgos
}
