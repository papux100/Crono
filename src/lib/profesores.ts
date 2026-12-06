// Agregar y quitar profesores (pantalla Profesores), en funciones puras. No mutan la entrada.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { IdProfesor, Profesor, Proyecto, Restriccion } from '../modelo/index.ts'

/** Siguiente código libre: el mayor P## más 1, con al menos 2 dígitos (P01 … P99, P100). */
export function siguienteIdProfesor(ids: readonly string[]): IdProfesor {
  let mayor = 0
  for (const id of ids) {
    const m = /^P(\d+)$/.exec(id)
    if (m) mayor = Math.max(mayor, Number(m[1]))
  }
  return `P${String(mayor + 1).padStart(2, '0')}`
}

/**
 * Agrega un profesor con el siguiente código: disponible toda la semana, sin máximo de horas por día
 * y que puede impartir cualquier materia (sin `materias`).
 */
export function agregarProfesor(proyecto: Proyecto): { proyecto: Proyecto; id: IdProfesor } {
  const id = siguienteIdProfesor(proyecto.profesores.map((p) => p.id))
  const profesor: Profesor = { id, ocupado: [], prefiereNo: [] }
  return { proyecto: { ...proyecto, profesores: [...proyecto.profesores, profesor] }, id }
}

export interface ResumenQuitarProfesor {
  /** Asignaciones que imparte (quedarán sin profesor). */
  asignaciones: number
  /** Clases suyas en el horario y cuántas de ellas son fijas. */
  clases: number
  fijas: number
  /** Restricciones por profesores que lo nombran. */
  restricciones: Restriccion[]
}

const loNombra = (r: Restriccion, id: string) => r.aplicaA.tipo === 'profesores' && r.aplicaA.ids.includes(id)

export function resumenQuitarProfesor(proyecto: Proyecto, id: IdProfesor): ResumenQuitarProfesor {
  const clases = proyecto.horario.filter((c) => c.profesor === id)
  return {
    asignaciones: proyecto.asignaciones.filter((a) => a.profesor === id).length,
    clases: clases.length,
    fijas: clases.filter((c) => c.fija).length,
    restricciones: proyecto.restricciones.filter((r) => loNombra(r, id)),
  }
}

/**
 * Quita un profesor: sus asignaciones y sus clases (fijas incluidas, que conservan día, hora y
 * salón) quedan con `profesor: null`, y sale de las restricciones por profesores que lo nombran.
 * Una restricción cuya lista queda vacía se conserva (no aplica a nadie).
 */
export function quitarProfesor(proyecto: Proyecto, id: IdProfesor): Proyecto {
  return {
    ...proyecto,
    profesores: proyecto.profesores.filter((p) => p.id !== id),
    asignaciones: proyecto.asignaciones.map((a) => (a.profesor === id ? { ...a, profesor: null } : a)),
    horario: proyecto.horario.map((c) => (c.profesor === id ? { ...c, profesor: null } : c)),
    restricciones: proyecto.restricciones.map((r) =>
      r.aplicaA.tipo === 'profesores' && r.aplicaA.ids.includes(id) ? { ...r, aplicaA: { tipo: 'profesores', ids: r.aplicaA.ids.filter((x) => x !== id) } } : r,
    ),
  }
}

/** Id que queda seleccionado al quitar uno: el siguiente de la lista, o el anterior si era el último. */
export function vecinoAlQuitar(ids: readonly string[], quitado: string): string | null {
  const i = ids.indexOf(quitado)
  const resto = ids.filter((x) => x !== quitado)
  if (resto.length === 0) return null
  return resto[Math.min(Math.max(i, 0), resto.length - 1)]
}

// ---------------------------------------------------------------------------
// Nombre del profesor (opcional). El id (P05) sigue siendo la clave en todo el proyecto; el nombre
// solo se muestra junto a él: "P05 · Ana". Ni `datos/` ni el algoritmo lo usan.
// ---------------------------------------------------------------------------

/** "P05 · Ana" si tiene nombre, "P05" si no, y "Sin profesor" con null. */
export function nombreProfesor(profesores: readonly Pick<Profesor, 'id' | 'nombre'>[], id: IdProfesor | null): string {
  if (id === null) return 'Sin profesor'
  const nombre = profesores.find((p) => p.id === id)?.nombre
  return nombre ? `${id} · ${nombre}` : id
}

/** En las tarjetas de la cuadrícula: solo el nombre si tiene ("Ana"), el id si no ("P05"). */
export function nombreCortoProfesor(profesores: readonly Pick<Profesor, 'id' | 'nombre'>[], id: IdProfesor): string {
  return profesores.find((p) => p.id === id)?.nombre || id
}

/** Cambia el nombre: se quitan los espacios de los extremos y, si queda vacío, se borra el campo. */
export function cambiarNombreProfesor(proyecto: Proyecto, id: IdProfesor, texto: string): Proyecto {
  const nombre = texto.trim()
  return {
    ...proyecto,
    profesores: proyecto.profesores.map((p) => {
      if (p.id !== id) return p
      const { nombre: _anterior, ...resto } = p
      return nombre ? { ...resto, nombre } : resto
    }),
  }
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Pone el nombre junto a cada id de profesor que aparece en un texto (los mensajes de la validación y
 * de la aptitud, que arma `src/algoritmo/` solo con el id): "P05" → "P05 · Ana". Solo cambia ids
 * completos (P1 no toca P10) de profesores con nombre.
 */
export function conNombresDeProfesor(texto: string, profesores: readonly Pick<Profesor, 'id' | 'nombre'>[]): string {
  const conNombre = profesores.filter((p) => p.nombre)
  if (conNombre.length === 0) return texto
  const nombres = new Map(conNombre.map((p) => [p.id, p.nombre!]))
  const ids = [...nombres.keys()].sort((a, b) => b.length - a.length).map(escapar)
  const patron = new RegExp(`(?<![\\p{L}\\p{N}_-])(${ids.join('|')})(?![\\p{L}\\p{N}_-])`, 'gu')
  return texto.replace(patron, (id) => `${id} · ${nombres.get(id)}`)
}
