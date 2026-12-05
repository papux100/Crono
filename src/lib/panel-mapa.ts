// Panel derecho del Mapa curricular, en funciones puras: la materia abierta, su borrador (lo que dice el
// formulario), la operación que espera confirmación y el aviso de cambios sin guardar.
//
// Cada función recibe el estado del panel y el proyecto, y devuelve los dos (el proyecto, la misma
// referencia si no cambió). La pantalla los guarda en `useInterfaz` y en `useProyecto`.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { IdMateria, Proyecto } from '../modelo/index.ts'
import { agregarMateria, editarMateria, efectoVacio, quitarMateria, textoEfecto, validarMateria, type DatosMateria, type Efecto, type TextoMateria } from './materias.ts'

/** Lo que dice el formulario: los campos escritos como texto y los demás con su valor. */
export interface BorradorMateria extends TextoMateria {
  semestre: number
  requiereComputo: boolean
  requiereProyector: boolean
  optativa: boolean
}

export type MateriaAbierta = { modo: 'editar'; id: IdMateria } | { modo: 'agregar'; semestre: number }

/** Lo que pide el usuario: abrir una tarjeta, el formulario vacío de un semestre o mover una tarjeta (arrastre). */
export type IntencionMapa = { tipo: 'editar'; id: IdMateria } | { tipo: 'agregar'; semestre: number } | { tipo: 'mover'; id: IdMateria; semestre: number }

/** Operación que espera confirmación, como dato: se resuelve contra el proyecto vigente al mostrarla y al aplicarla. */
export type OperacionMateria = { tipo: 'agregar'; datos: DatosMateria } | { tipo: 'editar'; id: IdMateria; datos: DatosMateria } | { tipo: 'quitar'; id: IdMateria }

export interface EstadoPanelMapa {
  abierta: MateriaAbierta | null
  borrador: BorradorMateria | null
  /** Se intentó guardar: los errores del formulario se muestran. */
  intento: boolean
  confirmacion: OperacionMateria | null
  /** Intención que espera Guardar, Descartar o Cancelar porque hay cambios sin guardar. */
  aviso: IntencionMapa | null
  /** Intención que se abre al terminar de guardar (se llegó por "Guardar" del aviso). */
  despues: IntencionMapa | null
}

export const PANEL_MAPA_INICIAL: EstadoPanelMapa = { abierta: null, borrador: null, intento: false, confirmacion: null, aviso: null, despues: null }

interface Resultado {
  panel: EstadoPanelMapa
  proyecto: Proyecto
}

// ---------------------------------------------------------------------------
// Borrador
// ---------------------------------------------------------------------------

export function borradorDe(datos: DatosMateria): BorradorMateria {
  return {
    nombre: datos.nombre,
    hc: String(datos.hc),
    hl: String(datos.hl),
    ht: String(datos.ht),
    semestre: datos.semestre,
    requiereComputo: datos.requiereComputo,
    requiereProyector: datos.requiereProyector,
    optativa: !!datos.optativa,
  }
}

/** Datos de una materia nueva antes de escribir nada. */
export const datosVacios = (semestre: number): DatosMateria => ({ nombre: '', semestre, hc: 2, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true })

/** Los datos que se guardarían, o los errores del formulario. `optativa` va siempre (false la quita). */
export function datosDeBorrador(b: BorradorMateria): { datos: DatosMateria | null; errores: ReturnType<typeof validarMateria> } {
  const errores = validarMateria(b)
  if (Object.keys(errores).length > 0) return { datos: null, errores }
  return {
    datos: {
      nombre: b.nombre.trim(),
      semestre: b.semestre,
      hc: Number(b.hc),
      hl: Number(b.hl),
      ht: Number(b.ht),
      requiereComputo: b.requiereComputo,
      requiereProyector: b.requiereProyector,
      optativa: b.optativa,
    },
    errores,
  }
}

/** Forma comparable de un borrador: nombre sin espacios en los extremos y horas como número si son enteras. */
function normal(b: BorradorMateria) {
  const horas = (t: string) => (t.trim() !== '' && Number.isInteger(Number(t)) ? Number(t) : `texto:${t}`)
  return JSON.stringify([b.nombre.trim(), horas(b.hc), horas(b.hl), horas(b.ht), b.semestre, b.requiereComputo, b.requiereProyector, b.optativa])
}

/** Si el borrador dice algo distinto de los datos con que se abrió (lo que se guardaría, no los espacios). */
export const borradorCambiado = (inicial: DatosMateria, b: BorradorMateria) => normal(borradorDe(inicial)) !== normal(b)

/** Datos con que se abrió el formulario: la materia guardada al editar, los vacíos del semestre al agregar. */
export function datosIniciales(panel: EstadoPanelMapa, proyecto: Pick<Proyecto, 'materias'>): DatosMateria | null {
  const { abierta } = panel
  if (!abierta) return null
  if (abierta.modo === 'agregar') return datosVacios(abierta.semestre)
  const m = proyecto.materias.find((x) => x.id === abierta.id)
  if (!m) return null
  const { id: _id, ...datos } = m
  return datos
}

/** Si el formulario abierto tiene cambios sin guardar. */
export function hayCambiosSinGuardar(panel: EstadoPanelMapa, proyecto: Pick<Proyecto, 'materias'>): boolean {
  const inicial = datosIniciales(panel, proyecto)
  return !!inicial && !!panel.borrador && borradorCambiado(inicial, panel.borrador)
}

/** "Computación Cuántica" o "la materia nueva": de qué es el formulario abierto (para el aviso). */
export function nombreAbierta(panel: EstadoPanelMapa, proyecto: Pick<Proyecto, 'materias'>): string {
  const { abierta } = panel
  if (!abierta) return ''
  if (abierta.modo === 'agregar') return 'la materia nueva'
  return proyecto.materias.find((m) => m.id === abierta.id)?.nombre ?? abierta.id
}

// ---------------------------------------------------------------------------
// Operaciones
// ---------------------------------------------------------------------------

/** Aplica la operación sobre el proyecto (sin confirmar): el proyecto nuevo, el efecto y el id de la materia agregada. */
export function resolverOperacion(proyecto: Proyecto, op: OperacionMateria): { proyecto: Proyecto; efecto: Efecto; id?: IdMateria } {
  if (op.tipo === 'agregar') return agregarMateria(proyecto, op.datos)
  if (op.tipo === 'editar') return editarMateria(proyecto, op.id, op.datos)
  return quitarMateria(proyecto, op.id)
}

const ordinal = (n: number) => `${n}.º semestre`

/** Si la edición solo cambia el semestre (es mover la materia). */
function soloSemestre(proyecto: Pick<Proyecto, 'materias'>, id: IdMateria, datos: DatosMateria): boolean {
  const m = proyecto.materias.find((x) => x.id === id)
  if (!m || m.semestre === datos.semestre) return false
  const { id: _id, ...antes } = m
  return normal(borradorDe({ ...antes, semestre: datos.semestre })) === normal(borradorDe(datos))
}

/** Título y botón de la confirmación: "¿Agregar X?", "¿Guardar los cambios de X?", "¿Mover X a 7.º semestre?" o "¿Quitar X?". */
export function tituloOperacion(op: OperacionMateria, proyecto: Pick<Proyecto, 'materias'>): { titulo: string; confirmar: string } {
  if (op.tipo === 'agregar') return { titulo: `¿Agregar ${op.datos.nombre}?`, confirmar: 'Agregar materia' }
  const nombre = proyecto.materias.find((m) => m.id === op.id)?.nombre ?? op.id
  if (op.tipo === 'quitar') return { titulo: `¿Quitar ${nombre}?`, confirmar: `Quitar ${nombre}` }
  if (soloSemestre(proyecto, op.id, op.datos)) return { titulo: `¿Mover ${nombre} a ${ordinal(op.datos.semestre)}?`, confirmar: 'Mover materia' }
  return { titulo: `¿Guardar los cambios de ${nombre}?`, confirmar: 'Guardar cambios' }
}

/** Lo que pasará en los grupos, en frases (`textoEfecto`), con los nombres de antes y de después. */
export function lineasOperacion(op: OperacionMateria, proyecto: Proyecto): string[] {
  const r = resolverOperacion(proyecto, op)
  return textoEfecto(r.efecto, { materias: [...r.proyecto.materias, ...proyecto.materias], profesores: proyecto.profesores })
}

// ---------------------------------------------------------------------------
// Acciones del panel
// ---------------------------------------------------------------------------

/** Abre una intención sin revisar cambios sin guardar. */
function abrir(intencion: IntencionMapa, proyecto: Proyecto, despues: IntencionMapa | null = null): Resultado {
  if (intencion.tipo === 'agregar') {
    return { panel: { ...PANEL_MAPA_INICIAL, abierta: { modo: 'agregar', semestre: intencion.semestre }, borrador: borradorDe(datosVacios(intencion.semestre)) }, proyecto }
  }
  const m = proyecto.materias.find((x) => x.id === intencion.id)
  if (!m) return { panel: PANEL_MAPA_INICIAL, proyecto }
  const { id: _id, ...datos } = m
  const panel: EstadoPanelMapa = { ...PANEL_MAPA_INICIAL, abierta: { modo: 'editar', id: m.id }, borrador: borradorDe(datos) }
  if (intencion.tipo === 'editar' || intencion.semestre === m.semestre) return { panel, proyecto }
  return guardar({ ...panel, borrador: { ...panel.borrador!, semestre: intencion.semestre }, despues }, proyecto)
}

/**
 * Lo que pasa al hacer clic en una tarjeta, en "Agregar materia" o al soltar una tarjeta en otra columna.
 * Si el formulario abierto tiene cambios sin guardar, deja el aviso y no cambia nada más.
 */
export function pedir(panel: EstadoPanelMapa, proyecto: Proyecto, intencion: IntencionMapa): Resultado {
  const misma = intencion.tipo === 'editar' && panel.abierta?.modo === 'editar' && panel.abierta.id === intencion.id
  if (misma) return { panel, proyecto }
  if (hayCambiosSinGuardar(panel, proyecto)) return { panel: { ...panel, aviso: intencion }, proyecto }
  return abrir(intencion, proyecto)
}

/** Cambia lo que dice el formulario. Una confirmación pendiente ya no correspondería: se quita. */
export function cambiarBorrador(panel: EstadoPanelMapa, borrador: BorradorMateria): EstadoPanelMapa {
  return { ...panel, borrador, confirmacion: null, despues: null }
}

/** Después de aplicar una operación: abre lo que corresponda (o la intención pendiente). */
function aplicar(panel: EstadoPanelMapa, proyecto: Proyecto, op: OperacionMateria): Resultado {
  const r = resolverOperacion(proyecto, op)
  if (panel.despues) return abrir(panel.despues, r.proyecto)
  if (op.tipo === 'quitar') return { panel: PANEL_MAPA_INICIAL, proyecto: r.proyecto }
  return abrir({ tipo: 'editar', id: op.tipo === 'agregar' ? r.id! : op.id }, r.proyecto)
}

/**
 * Guardar (o Agregar): con errores, los marca. Si no cambia ningún grupo, aplica directo; si cambia
 * alguno, deja la confirmación con lo que pasará.
 */
export function guardar(panel: EstadoPanelMapa, proyecto: Proyecto): Resultado {
  const { abierta, borrador } = panel
  if (!abierta || !borrador) return { panel, proyecto }
  const { datos } = datosDeBorrador(borrador)
  if (!datos) return { panel: { ...panel, intento: true, despues: null }, proyecto }
  if (abierta.modo === 'editar' && !hayCambiosSinGuardar(panel, proyecto)) {
    return panel.despues ? abrir(panel.despues, proyecto) : { panel: { ...panel, intento: false }, proyecto }
  }
  const op: OperacionMateria = abierta.modo === 'agregar' ? { tipo: 'agregar', datos } : { tipo: 'editar', id: abierta.id, datos }
  if (efectoVacio(resolverOperacion(proyecto, op).efecto)) return aplicar(panel, proyecto, op)
  return { panel: { ...panel, intento: false, aviso: null, confirmacion: op }, proyecto }
}

/** "Quitar materia": siempre pide confirmación. */
export function pedirQuitar(panel: EstadoPanelMapa, proyecto: Proyecto): Resultado {
  if (panel.abierta?.modo !== 'editar') return { panel, proyecto }
  return { panel: { ...panel, aviso: null, despues: null, confirmacion: { tipo: 'quitar', id: panel.abierta.id } }, proyecto }
}

/** Confirma la operación pendiente. */
export function confirmar(panel: EstadoPanelMapa, proyecto: Proyecto): Resultado {
  return panel.confirmacion ? aplicar(panel, proyecto, panel.confirmacion) : { panel, proyecto }
}

export const cancelarConfirmacion = (panel: EstadoPanelMapa): EstadoPanelMapa => ({ ...panel, confirmacion: null, despues: null })

/** Aviso de cambios sin guardar: Guardar guarda y después abre lo pedido. */
export function guardarYSeguir(panel: EstadoPanelMapa, proyecto: Proyecto): Resultado {
  if (!panel.aviso) return { panel, proyecto }
  return guardar({ ...panel, aviso: null, despues: panel.aviso }, proyecto)
}

/** Aviso de cambios sin guardar: Descartar abre lo pedido sin guardar. */
export function descartar(panel: EstadoPanelMapa, proyecto: Proyecto): Resultado {
  return panel.aviso ? abrir(panel.aviso, proyecto) : { panel, proyecto }
}

export const cancelarAviso = (panel: EstadoPanelMapa): EstadoPanelMapa => ({ ...panel, aviso: null })

/**
 * Después de un cambio hecho fuera del panel (reordenar columnas, quitar un semestre): el formulario de
 * una materia se recarga con sus datos nuevos (los cambios sin guardar se descartan) o se cierra si ya
 * no existe. El de una materia nueva se conserva.
 */
export function recargar(panel: EstadoPanelMapa, proyecto: Proyecto): EstadoPanelMapa {
  if (panel.abierta?.modo !== 'editar') return { ...panel, confirmacion: null, aviso: null, despues: null }
  return abrir({ tipo: 'editar', id: panel.abierta.id }, proyecto).panel
}
