// Abrir, guardar y respaldar el proyecto, y los ejemplos incluidos en el build.

import type { Proyecto } from '@/modelo'
import { useInterfaz, type Origen } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'
import publicado from '../../datos/horario-real.json'
import sintetico from '../../datos/sintetico.json'

const CLAVE_RESPALDO = 'crono:respaldo'

/** Revisión mínima de la forma de un proyecto (las secciones existen y son del tipo esperado). */
export function esProyecto(x: unknown): x is Proyecto {
  if (typeof x !== 'object' || x === null) return false
  const p = x as Record<string, unknown>
  const c = p.configuracion as Record<string, unknown> | undefined
  return (
    typeof c === 'object' &&
    c !== null &&
    Array.isArray(c.dias) &&
    typeof c.horaInicio === 'number' &&
    typeof c.horaFin === 'number' &&
    ['materias', 'grupos', 'asignaciones', 'profesores', 'salones', 'restricciones', 'horario'].every((k) => Array.isArray(p[k]))
  )
}

export type Ejemplo = 'sintetico' | 'publicado'

/** Copia nueva de un ejemplo incluido en el build. */
export function ejemplo(cual: Ejemplo): Proyecto {
  return structuredClone((cual === 'sintetico' ? sintetico : publicado) as unknown as Proyecto)
}

/**
 * Reemplaza el proyecto del store, ajusta la vista de Horarios y limpia la selección. `alAbrir` es
 * la copia contra la que se marca "(modificado)" y a la que vuelve Restablecer: el mismo proyecto,
 * salvo al arrancar con el respaldo de un ejemplo (ver `abrirRespaldo`).
 */
export function cargar(proyecto: Proyecto, origen: Origen, alAbrir: Proyecto = proyecto) {
  useProyecto.getState().cargarProyecto(proyecto)
  const ui = useInterfaz.getState()
  ui.setOrigen(origen)
  ui.seleccionarClase(null)
  ui.setProyectoAlAbrir(structuredClone(alAbrir))
  ui.setGuardado(proyecto)
  ui.setSemestresVacios([])
  ui.limpiarPaneles()
  if (!proyecto.profesores.some((p) => p.id === ui.profesorEditado)) ui.verProfesor(proyecto.profesores[0]?.id ?? null)
  if (!proyecto.grupos.some((g) => g.id === ui.grupoEditado)) ui.verGrupo(proyecto.grupos[0]?.id ?? null)
  if (!proyecto.salones.some((s) => s.id === ui.salonEditado)) ui.verSalon(proyecto.salones[0]?.id ?? null)
  const { tipo, id } = ui.vista
  const ids =
    tipo === 'grupo' ? proyecto.grupos.map((g) => g.id) : tipo === 'profesor' ? proyecto.profesores.map((p) => p.id) : proyecto.salones.map((s) => s.id)
  if (!id || !ids.includes(id)) {
    const grupo = proyecto.grupos.find((g) => g.id === '931') ?? proyecto.grupos[0]
    ui.verVista('grupo', grupo?.id ?? null)
  }
}

export function cargarEjemplo(cual: Ejemplo) {
  cargar(ejemplo(cual), cual)
}

/** Lee un archivo .json elegido por el usuario. Lanza un error legible si no es un proyecto. */
export async function leerArchivo(archivo: File): Promise<Proyecto> {
  let datos: unknown
  try {
    datos = JSON.parse(await archivo.text())
  } catch {
    throw new Error(`${archivo.name} no es un JSON válido.`)
  }
  if (!esProyecto(datos)) throw new Error(`${archivo.name} no tiene la forma de un proyecto de CRONO.`)
  return datos
}

/** Si el proyecto cambió desde que se abrió o desde el último Guardar (también por una corrida). */
export function haySinGuardar(): boolean {
  return useProyecto.getState().proyecto !== useInterfaz.getState().guardado
}

/** Guardar: descarga el proyecto actual y lo marca como guardado. */
export function guardar() {
  const proyecto = useProyecto.getState().proyecto
  descargar(proyecto)
  useInterfaz.getState().setGuardado(proyecto)
}

/** Descarga el proyecto como crono-<periodo>.json. */
export function descargar(proyecto: Proyecto) {
  const blob = new Blob([JSON.stringify(proyecto, null, 2) + '\n'], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `crono-${proyecto.configuracion.periodo || 'proyecto'}.json`
  a.click()
  URL.revokeObjectURL(url)
}

// ---------------------------------------------------------------------------
// Respaldo en localStorage
// ---------------------------------------------------------------------------

export interface Respaldo {
  proyecto: Proyecto
  origen: Origen
  /**
   * Copia al abrir, para "(modificado)" y Restablecer después de recargar. Se guarda cuando el origen no
   * es un ejemplo (proyecto nuevo, archivo o corrida); con un ejemplo, la copia es el ejemplo.
   */
  alAbrir?: Proyecto
  /** Había cambios sin guardar (para avisar antes de "Nuevo proyecto" también después de recargar). */
  sinGuardar?: boolean
}

const esEjemplo = (origen: Origen): origen is Ejemplo => origen === 'sintetico' || origen === 'publicado'

/** El respaldo guardado, o null si no hay, no es válido o localStorage no está disponible. */
export function leerRespaldo(): Respaldo | null {
  try {
    const texto = localStorage.getItem(CLAVE_RESPALDO)
    if (!texto) return null
    const r = JSON.parse(texto) as Partial<Respaldo>
    if (!esProyecto(r.proyecto)) return null
    return {
      proyecto: r.proyecto,
      origen: r.origen ?? 'archivo',
      ...(esProyecto(r.alAbrir) ? { alAbrir: r.alAbrir } : {}),
      ...(r.sinGuardar ? { sinGuardar: true } : {}),
    }
  } catch {
    return null
  }
}

function guardarRespaldo(respaldo: Respaldo): boolean {
  try {
    localStorage.setItem(CLAVE_RESPALDO, JSON.stringify(respaldo))
    return true
  } catch {
    return false
  }
}

/** El respaldo del estado actual: el proyecto, su origen, la copia al abrir (si no es un ejemplo) y si hay cambios sin guardar. */
export function respaldoActual(): Respaldo {
  const proyecto = useProyecto.getState().proyecto
  const { origen, proyectoAlAbrir } = useInterfaz.getState()
  return { proyecto, origen, ...(esEjemplo(origen) ? {} : { alAbrir: proyectoAlAbrir }), ...(haySinGuardar() ? { sinGuardar: true } : {}) }
}

/**
 * Carga un respaldo. Si su origen es un ejemplo, la copia "al abrir" es el ejemplo; si no, la que trae
 * el respaldo (o el propio respaldo si es de antes de guardarla). Así, después de recargar la página,
 * siguen la marca "(modificado)", Restablecer y el aviso de cambios sin guardar.
 */
export function abrirRespaldo(respaldo: Respaldo) {
  const { proyecto, origen } = respaldo
  cargar(proyecto, origen, esEjemplo(origen) ? ejemplo(origen) : (respaldo.alAbrir ?? proyecto))
  if (respaldo.sinGuardar) useInterfaz.getState().setGuardado(null)
}

/**
 * Carga el respaldo (o el sintético si no hay) y guarda un respaldo medio segundo después de cada
 * cambio del proyecto o de su origen.
 */
export function iniciarProyecto() {
  const respaldo = leerRespaldo()
  if (respaldo) abrirRespaldo(respaldo)
  else cargarEjemplo('sintetico')

  let pendiente: ReturnType<typeof setTimeout> | null = null
  const programar = () => {
    if (pendiente) clearTimeout(pendiente)
    pendiente = setTimeout(() => {
      const ok = guardarRespaldo(respaldoActual())
      useInterfaz.getState().setRespaldo(ok ? new Date() : null)
    }, 500)
  }
  useProyecto.subscribe((e, previo) => e.proyecto !== previo.proyecto && programar())
  useInterfaz.subscribe(
    (e, previo) => (e.origen !== previo.origen || e.proyectoAlAbrir !== previo.proyectoAlAbrir || e.guardado !== previo.guardado) && programar(),
  )
}
