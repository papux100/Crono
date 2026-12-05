// Datos generales del proyecto en funciones puras (no mutan la entrada): carrera y periodo de la barra
// superior, proyecto nuevo (plantilla ISyTE o en blanco), qué falta para poder correr y Limpiar horario.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Clase, Proyecto, Restriccion } from '../modelo/index.ts'
import { turnoDeRestriccion } from './grupos.ts'

export interface DatosProyecto {
  carrera: string
  periodo: string
}

/** Errores de los datos escritos (texto sin espacios en los extremos, no vacío); vacío si sirven. */
export function validarDatosProyecto(datos: DatosProyecto): Partial<Record<keyof DatosProyecto, string>> {
  const errores: Partial<Record<keyof DatosProyecto, string>> = {}
  if (!datos.carrera.trim()) errores.carrera = 'La carrera no puede quedar vacía.'
  if (!datos.periodo.trim()) errores.periodo = 'El periodo no puede quedar vacío.'
  return errores
}

/** Cambia carrera y periodo (sin espacios en los extremos). Si alguno queda vacío, no cambia nada. */
export function cambiarDatosProyecto(proyecto: Proyecto, datos: DatosProyecto): Proyecto {
  if (Object.keys(validarDatosProyecto(datos)).length) return proyecto
  return { ...proyecto, configuracion: { ...proyecto.configuracion, carrera: datos.carrera.trim(), periodo: datos.periodo.trim() } }
}

// ---------------------------------------------------------------------------
// Proyecto nuevo
// ---------------------------------------------------------------------------

export type Inicio = 'plantilla' | 'blanco'

/** Configuración de `base` (el ejemplo sintético) con la carrera y el periodo nuevos. */
function configuracionDe(base: Proyecto, datos: DatosProyecto): Proyecto['configuracion'] {
  return structuredClone({ ...base.configuracion, carrera: datos.carrera.trim(), periodo: datos.periodo.trim() })
}

/**
 * Plantilla ISyTE: configuración, materias, salones y restricciones de `base` (el ejemplo sintético),
 * sin grupos, asignaciones, profesores ni horario. Las restricciones por grupos guardan su turno
 * (`turnoDeRestriccion`) y quedan con la lista vacía, así un grupo nuevo entra solo a las de su turno;
 * las de profesores quedan vacías porque no hay profesores.
 */
export function plantillaISyTE(base: Proyecto, datos: DatosProyecto): Proyecto {
  const restricciones = base.restricciones.map((r): Restriccion => {
    if (r.aplicaA.tipo === 'grupos') {
      const turno = turnoDeRestriccion(r, base.grupos)
      return { ...structuredClone(r), ...(turno ? { turno } : {}), aplicaA: { tipo: 'grupos', ids: [] } }
    }
    if (r.aplicaA.tipo === 'profesores') return { ...structuredClone(r), aplicaA: { tipo: 'profesores', ids: [] } }
    return structuredClone(r)
  })
  return {
    configuracion: configuracionDe(base, datos),
    materias: structuredClone(base.materias),
    grupos: [],
    asignaciones: [],
    profesores: [],
    salones: structuredClone(base.salones),
    restricciones,
    horario: [],
  }
}

/** En blanco: solo la configuración de `base`; todo lo demás vacío. */
export function proyectoEnBlanco(base: Proyecto, datos: DatosProyecto): Proyecto {
  return { configuracion: configuracionDe(base, datos), materias: [], grupos: [], asignaciones: [], profesores: [], salones: [], restricciones: [], horario: [] }
}

export function proyectoNuevo(base: Proyecto, datos: DatosProyecto, inicio: Inicio): Proyecto {
  return inicio === 'plantilla' ? plantillaISyTE(base, datos) : proyectoEnBlanco(base, datos)
}

// ---------------------------------------------------------------------------
// Qué falta para poder correr
// ---------------------------------------------------------------------------

export interface HallazgoRequisito {
  nivel: 'error'
  regla: 'faltanDatos'
  mensaje: string
}

/**
 * Errores de la validación previa de Ejecutar cuando al proyecto le falta algo para poder correr (un
 * proyecto en blanco, por ejemplo). Explican qué falta y dónde se agrega. Bloquean Correr.
 */
export function requisitosParaCorrer(proyecto: Proyecto): HallazgoRequisito[] {
  const faltas: string[] = []
  const { dias, horaInicio, horaFin } = proyecto.configuracion
  if (dias.length === 0) faltas.push('No hay días activos en la configuración.')
  if (horaFin <= horaInicio) faltas.push(`La hora final (${horaFin}) debe ser mayor que la inicial (${horaInicio}).`)
  if (proyecto.materias.length === 0) faltas.push('No hay materias: agrégalas en Mapa curricular.')
  if (proyecto.grupos.length === 0) faltas.push('No hay grupos: crea uno en Grupos y asignaciones.')
  else if (proyecto.asignaciones.length === 0) faltas.push('Ningún grupo tiene materias con horas: agrega materias a su semestre en Mapa curricular.')
  if (!proyecto.salones.some((s) => !s.virtual)) faltas.push('No hay salones físicos: agrega uno en Salones.')
  return faltas.map((mensaje) => ({ nivel: 'error', regla: 'faltanDatos', mensaje }))
}

// ---------------------------------------------------------------------------
// Limpiar horario
// ---------------------------------------------------------------------------

export interface ResumenLimpiar {
  /** Clases no fijas que se quitan. */
  quitadas: number
  /** Clases fijas que se quedan. */
  fijas: number
}

export function resumenLimpiar(proyecto: Proyecto): ResumenLimpiar {
  const fijas = proyecto.horario.filter((c) => c.fija).length
  return { quitadas: proyecto.horario.length - fijas, fijas }
}

/** Quita del horario las clases no fijas; conserva todo lo demás. */
export function limpiarHorario(proyecto: Proyecto): Proyecto {
  return { ...proyecto, horario: proyecto.horario.filter((c: Clase) => c.fija) }
}
