// Restricciones (pantalla Restricciones), en funciones puras que no mutan la entrada. Toda restricción
// que se crea o se edita aquí aplica a todos los grupos (`aplicaA: { tipo: 'todos' }`).
//
// Las que vienen en un proyecto con otro alcance se respetan:
// - por grupos (como las dos de Actividades ISyTE del ejemplo sintético): se muestran con sus grupos,
//   se pueden convertir con "Aplicar a todos" y se pueden quitar;
// - por profesores, salones o semestres: solo lectura.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Configuracion, Dia, IdRestriccion, Proyecto, Restriccion, TipoRestriccion } from '../modelo/index.ts'
import { slugUnico } from './ids.ts'

/** Lo que dice el formulario: desde y hasta como texto mientras se escriben. */
export interface BorradorRestriccion {
  nombre: string
  dias: Dia[]
  desde: string
  hasta: string
  tipo: TipoRestriccion
}

/** Datos de una restricción para todos (sin id ni alcance). */
export interface DatosRestriccion {
  nombre: string
  dias: Dia[]
  desde: number
  hasta: number
  tipo: TipoRestriccion
}

export type ClaseRestriccion = 'editable' | 'porGrupos' | 'soloLectura'

/** editable: aplica a todos; porGrupos: se puede aplicar a todos o quitar; soloLectura: profesores, salones o semestres. */
export function clasificar(r: Restriccion): ClaseRestriccion {
  if (r.aplicaA.tipo === 'todos') return 'editable'
  if (r.aplicaA.tipo === 'grupos') return 'porGrupos'
  return 'soloLectura'
}

const nombresAlcance = { grupos: 'grupos', profesores: 'profesores', salones: 'salones', semestres: 'semestres' } as const

/** "todos los grupos", "grupos 931, 941, 961", "ningún grupo", "profesores P03", "semestres 3.º y 4.º"… */
export function textoAplicaA(r: Restriccion): string {
  const a = r.aplicaA
  if (a.tipo === 'todos') return 'todos los grupos'
  if (a.ids.length === 0) return a.tipo === 'grupos' ? 'ningún grupo' : `ningún ${a.tipo === 'profesores' ? 'profesor' : a.tipo === 'salones' ? 'salón' : 'semestre'}`
  const ids = a.tipo === 'semestres' ? a.ids.map((s) => `${s}.º`) : a.ids
  return `${nombresAlcance[a.tipo]} ${ids.join(', ')}`
}

export const NOTA_SOLO_LECTURA = 'Viene del archivo; esta pantalla solo crea restricciones para todos los grupos.'

export function borradorDe(r: DatosRestriccion): BorradorRestriccion {
  return { nombre: r.nombre, dias: [...r.dias], desde: String(r.desde), hasta: String(r.hasta), tipo: r.tipo }
}

/** Formulario vacío: el primer día activo, la primera hora del horario, obligatoria. */
export function borradorVacio(configuracion: Pick<Configuracion, 'dias' | 'horaInicio'>): BorradorRestriccion {
  return { nombre: '', dias: configuracion.dias.slice(0, 1), desde: String(configuracion.horaInicio), hasta: String(configuracion.horaInicio + 1), tipo: 'obligatoria' }
}

/**
 * Errores del formulario (vacío si sirve): nombre no vacío, al menos un día activo, desde y hasta
 * enteros con desde < hasta, dentro de horaInicio y horaFin (hasta es exclusiva, como en el modelo).
 */
export function validarRestriccion(
  b: BorradorRestriccion,
  configuracion: Pick<Configuracion, 'dias' | 'horaInicio' | 'horaFin'>,
): Partial<Record<'nombre' | 'dias' | 'horas', string>> {
  const errores: Partial<Record<'nombre' | 'dias' | 'horas', string>> = {}
  if (!b.nombre.trim()) errores.nombre = 'El nombre no puede quedar vacío.'
  if (!b.dias.some((d) => configuracion.dias.includes(d))) errores.dias = 'Elige al menos un día.'
  const desde = Number(b.desde)
  const hasta = Number(b.hasta)
  const { horaInicio, horaFin } = configuracion
  if (b.desde.trim() === '' || b.hasta.trim() === '' || !Number.isInteger(desde) || !Number.isInteger(hasta)) errores.horas = 'Desde y hasta son horas enteras.'
  else if (desde >= hasta) errores.horas = 'Desde debe ser menor que hasta.'
  else if (desde < horaInicio || hasta > horaFin) errores.horas = `Las horas van de ${horaInicio} a ${horaFin}.`
  return errores
}

/** Los datos del borrador, o null si tiene errores. Los días van en el orden de la configuración. */
export function datosDeBorrador(b: BorradorRestriccion, configuracion: Pick<Configuracion, 'dias' | 'horaInicio' | 'horaFin'>): DatosRestriccion | null {
  if (Object.keys(validarRestriccion(b, configuracion)).length > 0) return null
  return { nombre: b.nombre.trim(), dias: configuracion.dias.filter((d) => b.dias.includes(d)), desde: Number(b.desde), hasta: Number(b.hasta), tipo: b.tipo }
}

/** Agrega una restricción para todos, con un id generado del nombre. */
export function agregarRestriccion(proyecto: Proyecto, datos: DatosRestriccion): { proyecto: Proyecto; id: IdRestriccion } {
  const id = slugUnico(
    datos.nombre,
    proyecto.restricciones.map((r) => r.id),
    'restriccion',
  )
  const nueva: Restriccion = { id, ...datos, aplicaA: { tipo: 'todos' } }
  return { proyecto: { ...proyecto, restricciones: [...proyecto.restricciones, nueva] }, id }
}

/** Edita una restricción para todos (el id no cambia). Las de otro alcance no se tocan. */
export function editarRestriccion(proyecto: Proyecto, id: IdRestriccion, datos: DatosRestriccion): Proyecto {
  return {
    ...proyecto,
    restricciones: proyecto.restricciones.map((r) => (r.id === id && clasificar(r) === 'editable' ? { id, ...datos, aplicaA: { tipo: 'todos' } } : r)),
  }
}

/** Quita una restricción para todos o por grupos. Las de solo lectura no se quitan. */
export function quitarRestriccion(proyecto: Proyecto, id: IdRestriccion): Proyecto {
  return { ...proyecto, restricciones: proyecto.restricciones.filter((r) => r.id !== id || clasificar(r) === 'soloLectura') }
}

/** "Aplicar a todos": una restricción por grupos pasa a aplicar a todos (y deja de tener turno). */
export function aplicarATodos(proyecto: Proyecto, id: IdRestriccion): Proyecto {
  return {
    ...proyecto,
    restricciones: proyecto.restricciones.map((r) => {
      if (r.id !== id || clasificar(r) !== 'porGrupos') return r
      const { turno: _turno, ...resto } = r
      return { ...resto, aplicaA: { tipo: 'todos' } }
    }),
  }
}
