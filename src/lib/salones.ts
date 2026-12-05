// Pantalla Salones, en funciones puras: editar los datos de un salón, agregarlo, quitarlo (con las
// clases fijas reubicadas en otro salón libre o quitadas) y tomar de la evaluación las violaciones del
// salón para el aviso. No mutan la entrada.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { ResultadoAptitud, Violacion } from '../algoritmo/aptitud.ts'
import type { Regla } from '../algoritmo/reglas.ts'
import { alumnosPorBloque, salonCumple, type Clase, type IdSalon, type Proyecto, type Restriccion, type Salon } from '../modelo/index.ts'

/** Reglas que avisa la pantalla Salones: clases en horas ocupadas o que ya no caben. */
export const REGLAS_AVISO_SALON = ['salonOcupado', 'capacidad', 'computadoras', 'proyector'] as const satisfies readonly Regla[]
export type ReglaAvisoSalon = (typeof REGLAS_AVISO_SALON)[number]

/** Violaciones del salón (de la evaluación con detalle, la misma de Evaluación); las excluidas no cuentan. */
export function violacionesDelSalon(resultado: ResultadoAptitud, salon: string, excluidas: readonly Regla[] = []): Violacion[] {
  return resultado.violaciones.filter(
    (v) => v.salon === salon && (REGLAS_AVISO_SALON as readonly Regla[]).includes(v.regla) && !excluidas.includes(v.regla),
  )
}

export interface ResumenAvisoSalon {
  regla: ReglaAvisoSalon
  /** Horas en violación. */
  horas: number
  /** Clases distintas. */
  clases: number
}

/** Una entrada por regla con violaciones, en el orden de `REGLAS_AVISO_SALON`. */
export function resumenAvisoSalon(violaciones: readonly Violacion[]): ResumenAvisoSalon[] {
  return REGLAS_AVISO_SALON.flatMap((regla) => {
    const deRegla = violaciones.filter((v) => v.regla === regla)
    if (!deRegla.length) return []
    return [{ regla, horas: deRegla.reduce((s, v) => s + v.cantidad, 0), clases: new Set(deRegla.flatMap((v) => v.clases)).size }]
  })
}

/** Capacidad escrita por el usuario: entero de 1 o más, o null si no sirve. */
export function validarCapacidad(texto: string): number | null {
  if (texto.trim() === '') return null
  const n = Number(texto)
  return Number.isInteger(n) && n >= 1 ? n : null
}

/** Cambia los datos de un salón. Cambiar la capacidad quita la marca `capacidadPorConfirmar`. */
export function cambiarSalon(proyecto: Proyecto, id: IdSalon, cambio: Partial<Omit<Salon, 'id'>>): Proyecto {
  return {
    ...proyecto,
    salones: proyecto.salones.map((s) => {
      if (s.id !== id) return s
      const nuevo: Salon = { ...s, ...cambio }
      if (cambio.capacidad !== undefined && cambio.capacidad !== s.capacidad) delete nuevo.capacidadPorConfirmar
      return nuevo
    }),
  }
}

/** Regresa los datos del salón (todo menos el id) a los de la copia al abrir. */
export function restablecerSalon(proyecto: Proyecto, previo: Salon): Proyecto {
  return { ...proyecto, salones: proyecto.salones.map((s) => (s.id === previo.id ? structuredClone(previo) : s)) }
}

/** Salón nuevo: aula, sin edificio, con proyector y sin computadoras, libre toda la semana. */
export function agregarSalon(proyecto: Proyecto, id: IdSalon, capacidad: number): Proyecto {
  const salon: Salon = { id, edificio: '', tipo: 'aula', capacidad, computadoras: false, proyector: true, ocupado: [] }
  return { ...proyecto, salones: [...proyecto.salones, salon] }
}

const loNombra = (r: Restriccion, id: string) => r.aplicaA.tipo === 'salones' && r.aplicaA.ids.includes(id)

export interface ResumenQuitarSalon {
  /** Clases no fijas en el salón: se quitan del horario. */
  noFijas: Clase[]
  /** Clases fijas en el salón: se reubican en otro salón o se quitan. */
  fijas: Clase[]
  /** Grupos con el salón como `salonPreferido`. */
  grupos: string[]
  /** Restricciones por salones que lo nombran. */
  restricciones: Restriccion[]
}

export function resumenQuitarSalon(proyecto: Proyecto, id: IdSalon): ResumenQuitarSalon {
  const clases = proyecto.horario.filter((c) => c.salon === id)
  return {
    noFijas: clases.filter((c) => !c.fija),
    fijas: clases.filter((c) => c.fija),
    grupos: proyecto.grupos.filter((g) => g.salonPreferido === id).map((g) => g.id),
    restricciones: proyecto.restricciones.filter((r) => loNombra(r, id)),
  }
}

type Lugar = Pick<Clase, 'dia' | 'hora' | 'duracion'>

const seEnciman = (a: Lugar, b: Lugar) => a.dia === b.dia && a.hora < b.hora + b.duracion && b.hora < a.hora + a.duracion

/**
 * El salón está libre en ese lugar: un virtual siempre; uno físico, sin `ocupado` en esas horas, sin
 * restricción obligatoria por salones que lo nombre y sin otra clase de `otras` que se encime. No revisa
 * capacidad ni equipo (eso es `salonCumple`).
 */
export function salonLibre(proyecto: Proyecto, salon: Salon, lugar: Lugar, otras: readonly Clase[]): boolean {
  if (salon.virtual) return true
  const horas = Array.from({ length: lugar.duracion }, (_, i) => lugar.hora + i)
  if (salon.ocupado.some(([d, h]) => d === lugar.dia && horas.includes(h))) return false
  const bloqueado = proyecto.restricciones.some(
    (r) => r.tipo === 'obligatoria' && loNombra(r, salon.id) && r.dias.includes(lugar.dia) && horas.some((h) => h >= r.desde && h < r.hasta),
  )
  if (bloqueado) return false
  return !otras.some((c) => c.salon === salon.id && seEnciman(c, lugar))
}

/**
 * Salones a los que se puede mover una clase fija del salón que se quita, conservando día y hora:
 * cumplen capacidad y equipo (`salonCumple`, con los alumnos del bloque) y están libres a esa hora (sin
 * `ocupado`, sin restricción obligatoria por salones y sin otra clase). Las otras clases del salón que
 * se quita no cuentan, salvo las fijas que ya se eligieron para otro salón (`elegidos`).
 *
 * Una clase dentro de `horaInicio`–`horaFin` solo va a salones físicos; una fuera (la virtual del 931
 * de 21 a 23) solo a virtuales, que no chocan. Lista vacía: la única opción es quitarla del horario.
 */
export function salonesAlternativos(
  proyecto: Proyecto,
  clase: Clase,
  quitado: IdSalon,
  elegidos: Readonly<Record<string, IdSalon | null>> = {},
): Salon[] {
  const { horaInicio, horaFin } = proyecto.configuracion
  const grupo = proyecto.grupos.find((g) => g.id === clase.grupo)
  const materia = proyecto.materias.find((m) => m.id === clase.materia)
  const alumnos = grupo ? alumnosPorBloque(grupo.alumnos, clase.subgrupo ? 2 : 1) : 0
  const dentro = clase.hora >= horaInicio && clase.hora + clase.duracion <= horaFin

  // Dónde quedan las demás clases si se quita el salón: las del salón quitado solo si son fijas ya elegidas.
  const otras = proyecto.horario.flatMap((c): Clase[] => {
    if (c.id === clase.id) return []
    if (c.salon !== quitado) return [c]
    const destino = elegidos[c.id]
    return c.fija && destino ? [{ ...c, salon: destino }] : []
  })

  return proyecto.salones.filter((s) => {
    if (s.id === quitado) return false
    if (dentro ? s.virtual : !s.virtual) return false
    if (materia ? !salonCumple(s, materia, clase.componente, alumnos) : !s.virtual && s.capacidad < alumnos) return false
    return salonLibre(proyecto, s, clase, otras)
  })
}

/**
 * Quita un salón:
 * - las clases no fijas en él salen del horario;
 * - cada fija va al salón de `reubicar` (conserva día, hora y sigue fija) o sale con null o sin entrada;
 * - se borra `salonPreferido` de los grupos que lo tenían;
 * - sale de las restricciones por salones (una lista vacía se conserva y no aplica a nadie).
 */
export function quitarSalon(proyecto: Proyecto, id: IdSalon, reubicar: Readonly<Record<string, IdSalon | null>> = {}): Proyecto {
  return {
    ...proyecto,
    salones: proyecto.salones.filter((s) => s.id !== id),
    horario: proyecto.horario.flatMap((c): Clase[] => {
      if (c.salon !== id) return [c]
      const destino = c.fija ? reubicar[c.id] : null
      return destino ? [{ ...c, salon: destino }] : []
    }),
    grupos: proyecto.grupos.map((g) => {
      if (g.salonPreferido !== id) return g
      const { salonPreferido: _quitado, ...resto } = g
      return resto
    }),
    restricciones: proyecto.restricciones.map((r) =>
      r.aplicaA.tipo === 'salones' && r.aplicaA.ids.includes(id) ? { ...r, aplicaA: { tipo: 'salones', ids: r.aplicaA.ids.filter((x) => x !== id) } } : r,
    ),
  }
}

/**
 * Elección inicial para cada clase fija del salón que se quita: el primer salón alternativo libre,
 * tomando en cuenta las elecciones de las fijas anteriores; null (quitarla) si no hay ninguno.
 */
export function eleccionesIniciales(proyecto: Proyecto, id: IdSalon): Record<string, IdSalon | null> {
  const elegidos: Record<string, IdSalon | null> = {}
  for (const c of proyecto.horario) {
    if (c.salon !== id || !c.fija) continue
    elegidos[c.id] = salonesAlternativos(proyecto, c, id, elegidos)[0]?.id ?? null
  }
  return elegidos
}

/**
 * Clases fijas cuya elección ya no sirve (otra fija tomó ese salón a la misma hora, por ejemplo).
 * Con alguna, no se puede confirmar.
 */
export function eleccionesInvalidas(proyecto: Proyecto, id: IdSalon, elegidos: Readonly<Record<string, IdSalon | null>>): string[] {
  return proyecto.horario
    .filter((c) => c.salon === id && c.fija)
    .filter((c) => {
      const destino = elegidos[c.id] ?? null
      return destino !== null && !salonesAlternativos(proyecto, c, id, elegidos).some((s) => s.id === destino)
    })
    .map((c) => c.id)
}
