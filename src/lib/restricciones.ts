// Restricciones (pantalla Restricciones), en funciones puras que no mutan la entrada. Una restricción
// que se crea o se edita aquí aplica a todos los grupos o a grupos elegidos. Con grupos elegidos del
// mismo turno, la casilla "Agregar automáticamente los grupos nuevos de este turno" decide
// `Restriccion.turno`: el turno si está marcada, null si no (ver el modelo). Las por profesores,
// salones o semestres que traiga un proyecto son de solo lectura.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Configuracion, Dia, Grupo, IdRestriccion, Proyecto, Restriccion, TipoRestriccion } from '../modelo/index.ts'
import { turnoDeRestriccion, type TurnoGrupo } from './grupos.ts'
import { slugUnico } from './ids.ts'

export type Alcance = 'todos' | 'grupos'

/** Lo que dice el formulario: desde y hasta como texto mientras se escriben. */
export interface BorradorRestriccion {
  nombre: string
  dias: Dia[]
  desde: string
  hasta: string
  tipo: TipoRestriccion
  alcance: Alcance
  /** Grupos marcados (con alcance 'grupos'). */
  grupos: string[]
  /** "Agregar automáticamente los grupos nuevos de este turno" (solo si los marcados tienen un turno común). */
  automatico: boolean
}

/** Datos de una restricción editable (sin id). */
export interface DatosRestriccion {
  nombre: string
  dias: Dia[]
  desde: number
  hasta: number
  tipo: TipoRestriccion
  aplicaA: { tipo: 'todos' } | { tipo: 'grupos'; ids: string[] }
  /** Con grupos elegidos de un mismo turno: el turno (entran los nuevos) o null (no entran). */
  turno?: TurnoGrupo | null
}

export type ClaseRestriccion = 'editable' | 'soloLectura'

/** editable: aplica a todos o a grupos elegidos; soloLectura: profesores, salones o semestres. */
export function clasificar(r: Restriccion): ClaseRestriccion {
  return r.aplicaA.tipo === 'todos' || r.aplicaA.tipo === 'grupos' ? 'editable' : 'soloLectura'
}

const nombresAlcance = { grupos: 'grupos', profesores: 'profesores', salones: 'salones', semestres: 'semestres' } as const

/** "todos los grupos", "grupos 931, 941, 961", "ningún grupo", "profesores P03", "semestres 3.º, 4.º"… */
export function textoAplicaA(r: Restriccion): string {
  const a = r.aplicaA
  if (a.tipo === 'todos') return 'todos los grupos'
  if (a.ids.length === 0) return a.tipo === 'grupos' ? 'ningún grupo' : `ningún ${a.tipo === 'profesores' ? 'profesor' : a.tipo === 'salones' ? 'salón' : 'semestre'}`
  const ids = a.tipo === 'semestres' ? a.ids.map((s) => `${s}.º`) : a.ids
  return `${nombresAlcance[a.tipo]} ${ids.join(', ')}`
}

export const NOTA_SOLO_LECTURA = 'Viene del archivo; esta pantalla solo edita restricciones para todos los grupos o para grupos elegidos.'

/**
 * Borrador de una restricción. La casilla automática sale marcada si hoy recibe grupos nuevos de un
 * turno (`turnoDeRestriccion`: su campo `turno` o, sin campo, el turno común de sus grupos).
 */
export function borradorDe(r: Omit<Restriccion, 'id'>, grupos: readonly Grupo[]): BorradorRestriccion {
  const porGrupos = r.aplicaA.tipo === 'grupos'
  return {
    nombre: r.nombre,
    dias: [...r.dias],
    desde: String(r.desde),
    hasta: String(r.hasta),
    tipo: r.tipo,
    alcance: porGrupos ? 'grupos' : 'todos',
    grupos: r.aplicaA.tipo === 'grupos' ? [...r.aplicaA.ids] : [],
    automatico: porGrupos && !!turnoDeRestriccion(r as Restriccion, grupos),
  }
}

/** Formulario vacío: el primer día activo, la primera hora del horario, obligatoria, para todos. */
export function borradorVacio(configuracion: Pick<Configuracion, 'dias' | 'horaInicio'>): BorradorRestriccion {
  return {
    nombre: '',
    dias: configuracion.dias.slice(0, 1),
    desde: String(configuracion.horaInicio),
    hasta: String(configuracion.horaInicio + 1),
    tipo: 'obligatoria',
    alcance: 'todos',
    grupos: [],
    automatico: false,
  }
}

export type Atajo = 'todos' | 'matutinos' | 'vespertinos' | 'ninguno'

/** Grupos que marca cada atajo, en el orden del proyecto. */
export function gruposDelAtajo(grupos: readonly Grupo[], atajo: Atajo): string[] {
  if (atajo === 'ninguno') return []
  if (atajo === 'todos') return grupos.map((g) => g.id)
  const turno = atajo === 'matutinos' ? 'matutino' : 'vespertino'
  return grupos.filter((g) => g.turno === turno).map((g) => g.id)
}

/** El turno común de los grupos marcados (sin contar libre), o undefined si no hay o son de turnos distintos. */
export function turnoComun(ids: readonly string[], grupos: readonly Grupo[]): TurnoGrupo | undefined {
  const turnos = new Set(ids.map((id) => grupos.find((g) => g.id === id)?.turno))
  if (ids.length === 0 || turnos.size !== 1) return undefined
  const [turno] = turnos
  return turno === 'matutino' || turno === 'vespertino' ? turno : undefined
}

export type ErroresRestriccion = Partial<Record<'nombre' | 'dias' | 'horas' | 'grupos', string>>

/**
 * Errores del formulario (vacío si sirve): nombre no vacío, al menos un día activo, desde y hasta
 * enteros con desde < hasta, dentro de horaInicio y horaFin (hasta es exclusiva, como en el modelo), y
 * con grupos elegidos, al menos uno marcado.
 */
export function validarRestriccion(b: BorradorRestriccion, configuracion: Pick<Configuracion, 'dias' | 'horaInicio' | 'horaFin'>): ErroresRestriccion {
  const errores: ErroresRestriccion = {}
  if (!b.nombre.trim()) errores.nombre = 'El nombre no puede quedar vacío.'
  if (!b.dias.some((d) => configuracion.dias.includes(d))) errores.dias = 'Elige al menos un día.'
  const desde = Number(b.desde)
  const hasta = Number(b.hasta)
  const { horaInicio, horaFin } = configuracion
  if (b.desde.trim() === '' || b.hasta.trim() === '' || !Number.isInteger(desde) || !Number.isInteger(hasta)) errores.horas = 'Desde y hasta son horas enteras.'
  else if (desde >= hasta) errores.horas = 'Desde debe ser menor que hasta.'
  else if (desde < horaInicio || hasta > horaFin) errores.horas = `Las horas van de ${horaInicio} a ${horaFin}.`
  if (b.alcance === 'grupos' && b.grupos.length === 0) errores.grupos = 'Marca al menos un grupo.'
  return errores
}

/**
 * Los datos del borrador, o null si tiene errores. Los días van en el orden de la configuración y los
 * grupos en el del proyecto. Con grupos elegidos de un mismo turno, `turno` es ese turno (casilla
 * marcada) o null; con turnos distintos no lleva `turno`.
 */
export function datosDeBorrador(
  b: BorradorRestriccion,
  configuracion: Pick<Configuracion, 'dias' | 'horaInicio' | 'horaFin'>,
  grupos: readonly Grupo[],
): DatosRestriccion | null {
  if (Object.keys(validarRestriccion(b, configuracion)).length > 0) return null
  const base = { nombre: b.nombre.trim(), dias: configuracion.dias.filter((d) => b.dias.includes(d)), desde: Number(b.desde), hasta: Number(b.hasta), tipo: b.tipo }
  if (b.alcance === 'todos') return { ...base, aplicaA: { tipo: 'todos' } }
  const ids = [...grupos.map((g) => g.id).filter((id) => b.grupos.includes(id)), ...b.grupos.filter((id) => !grupos.some((g) => g.id === id))]
  const turno = turnoComun(ids, grupos)
  return { ...base, aplicaA: { tipo: 'grupos', ids }, ...(turno ? { turno: b.automatico ? turno : null } : {}) }
}

/** Forma comparable de un borrador: sin espacios en el nombre, días y grupos como conjuntos, y la casilla solo si se muestra. */
function normal(b: BorradorRestriccion, grupos: readonly Grupo[]): string {
  const porGrupos = b.alcance === 'grupos'
  return JSON.stringify([
    b.nombre.trim(),
    [...b.dias].sort(),
    b.desde.trim(),
    b.hasta.trim(),
    b.tipo,
    b.alcance,
    porGrupos ? [...b.grupos].sort() : [],
    porGrupos && !!turnoComun(b.grupos, grupos) && b.automatico,
  ])
}

/** El borrador dice lo mismo que la restricción (nombre, días, horas, tipo, alcance, grupos y la casilla automática). */
export function borradorSinCambios(r: Restriccion, b: BorradorRestriccion, grupos: readonly Grupo[]): boolean {
  return normal(borradorDe(r, grupos), grupos) === normal(b, grupos)
}

/** Agrega una restricción (para todos o para grupos elegidos), con un id generado del nombre. */
export function agregarRestriccion(proyecto: Proyecto, datos: DatosRestriccion): { proyecto: Proyecto; id: IdRestriccion } {
  const id = slugUnico(
    datos.nombre,
    proyecto.restricciones.map((r) => r.id),
    'restriccion',
  )
  const nueva: Restriccion = { id, ...datos }
  return { proyecto: { ...proyecto, restricciones: [...proyecto.restricciones, nueva] }, id }
}

/** Edita una restricción editable (el id no cambia); sin `turno` en los datos, se quita. Las de solo lectura no se tocan. */
export function editarRestriccion(proyecto: Proyecto, id: IdRestriccion, datos: DatosRestriccion): Proyecto {
  return {
    ...proyecto,
    restricciones: proyecto.restricciones.map((r) => (r.id === id && clasificar(r) === 'editable' ? { id, ...datos } : r)),
  }
}

/**
 * Guardar del formulario: si el borrador no cambió respecto a la restricción, no escribe nada (así abrir
 * y guardar sin tocar no marca "(modificado)" por escribir un turno que se deducía). Si cambió y sirve,
 * la edita. Devuelve el mismo proyecto si no hay nada que guardar.
 */
export function guardarBorrador(proyecto: Proyecto, id: IdRestriccion, b: BorradorRestriccion): Proyecto {
  const r = proyecto.restricciones.find((x) => x.id === id)
  if (!r || clasificar(r) !== 'editable' || borradorSinCambios(r, b, proyecto.grupos)) return proyecto
  const datos = datosDeBorrador(b, proyecto.configuracion, proyecto.grupos)
  return datos ? editarRestriccion(proyecto, id, datos) : proyecto
}

/** Quita una restricción editable. Las de solo lectura no se quitan. */
export function quitarRestriccion(proyecto: Proyecto, id: IdRestriccion): Proyecto {
  return { ...proyecto, restricciones: proyecto.restricciones.filter((r) => r.id !== id || clasificar(r) === 'soloLectura') }
}
