// Fijar y desfijar clases (modo corrección, pantalla Horarios y panel Detalles), en funciones puras.
//
// Qué hace el algoritmo con ellas (`prepararProblema` en src/algoritmo/representacion.ts, sin cambios):
// con "respetar fijas", las fijas son genes inmóviles y sus horas se descuentan de su asignación; todas
// las clases no fijas del proyecto se ignoran y sus horas se vuelven a programar desde cero, en salones
// físicos que cumplen y dentro de `horaInicio`–`horaFin`. Por eso una clase desfijada en salón virtual o
// fuera del horario (la de 931 Metodología T, lunes de 21 a 23) queda, al ejecutar, en un salón físico
// dentro del horario y deja de ser en línea. Mientras no se ejecute, la aptitud la marca fuera de
// horario: la exención es solo para una clase fija en salón virtual.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Clase, Proyecto } from '../modelo/index.ts'

/** Marca o desmarca como fijas las clases con esos ids. No mueve nada. */
export function fijarClases(proyecto: Proyecto, ids: Iterable<string>, fija: boolean): Proyecto {
  const conjunto = new Set(ids)
  return { ...proyecto, horario: proyecto.horario.map((c) => (conjunto.has(c.id) && c.fija !== fija ? { ...c, fija } : c)) }
}

export interface AvisoDesfijar {
  /** Está en un salón virtual: al ejecutar irá a uno físico y dejará de ser en línea. */
  virtual: boolean
  /** Está fuera de `horaInicio`–`horaFin`: al ejecutar irá dentro del horario. */
  fueraDeHorario: boolean
}

/**
 * Por qué conviene avisar antes de desfijar una clase: está en un salón virtual o fuera del horario (el
 * algoritmo solo coloca clases en salones físicos dentro del horario). null si no hace falta avisar.
 * No bloquea: fijar es el modo corrección.
 */
export function avisoAlDesfijar(proyecto: Proyecto, clase: Clase): AvisoDesfijar | null {
  const virtual = !!proyecto.salones.find((s) => s.id === clase.salon)?.virtual
  const { horaInicio, horaFin } = proyecto.configuracion
  const fueraDeHorario = clase.hora < horaInicio || clase.hora + clase.duracion > horaFin
  return virtual || fueraDeHorario ? { virtual, fueraDeHorario } : null
}

/** Texto del aviso para el panel Detalles y la pantalla Horarios. */
export function textoAvisoDesfijar(aviso: AvisoDesfijar): string {
  const destino = aviso.virtual
    ? `la pondrá en un salón físico${aviso.fueraDeHorario ? ' dentro del horario' : ''} y dejará de ser en línea`
    : 'la pondrá dentro del horario'
  // Fija y virtual, la aptitud no la cuenta fuera de horario; desfijada, sí.
  const mientras = aviso.virtual && aviso.fueraDeHorario ? ' Mientras no ejecutes, la evaluación la marca fuera de horario.' : ''
  return `Al volver a ejecutar, el algoritmo ${destino}.${mientras}`
}

/** Clases del grupo que cambiarían con "Fijar todas" o "Desfijar todas". */
export function clasesDelGrupo(proyecto: Proyecto, grupo: string, fija: boolean): Clase[] {
  return proyecto.horario.filter((c) => c.grupo === grupo && c.fija !== fija)
}

/**
 * Clases no fijas fuera de `horaInicio`–`horaFin` (por ejemplo, la virtual de 21 a 23 recién
 * desfijada). Horarios las avisa hasta que se ejecute (el algoritmo las reacomoda) o se vuelvan a fijar.
 */
export function desfijadasFueraDeHorario(proyecto: Proyecto): Clase[] {
  return proyecto.horario.filter((c) => !c.fija && avisoAlDesfijar(proyecto, c)?.fueraDeHorario)
}

/** Mensaje de Horarios para una clase desfijada y fuera del horario. */
export const textoDesfijadaFuera = (nombre: string) => `${nombre} está desfijada y fuera del horario; ejecuta para reacomodarla.`
