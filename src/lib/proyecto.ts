// Datos generales del proyecto (carrera y periodo de la barra superior), en funciones puras. No
// mutan la entrada.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Proyecto } from '../modelo/index.ts'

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
