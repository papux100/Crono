import { create } from 'zustand'
import type { Progreso, ResultadoCorrida } from '@/algoritmo/memetico'
import { proyectoVacio, type Proyecto } from '@/modelo'

// Estado de la interfaz (no se guarda en el JSON del proyecto): pantalla activa, vista de Horarios,
// clase seleccionada, origen del proyecto, la corrida del algoritmo, lo que se edita en cada pantalla
// y la copia del proyecto al abrirlo (para Restablecer y para marcar "(modificado)").

export type Pantalla = 'horarios' | 'evaluacion' | 'ejecutar' | 'profesores' | 'grupos' | 'salones' | 'mapa'
export type TipoVista = 'grupo' | 'profesor' | 'salon'
export type PestanaPanel = 'detalles' | 'algoritmo'

/**
 * De dónde salió el proyecto. Con 'publicado' (datos/horario-real.json) la evaluación excluye las
 * reglas de profesor. 'nuevo' es un proyecto creado con "Nuevo proyecto" (plantilla o en blanco).
 */
export type Origen = 'sintetico' | 'publicado' | 'archivo' | 'corrida' | 'nuevo'

export type EstadoCorrida = 'inactiva' | 'corriendo' | 'cancelando' | 'terminada' | 'error'

export interface Corrida {
  estado: EstadoCorrida
  /** Puntos para la gráfica: la primera generación, cada mejora del mejor y la última. */
  puntos: Progreso[]
  /** Última generación recibida. */
  ultimo: Progreso | null
  resultado: ResultadoCorrida | null
  mensaje: string | null
}

export const CORRIDA_INICIAL: Corrida = { estado: 'inactiva', puntos: [], ultimo: null, resultado: null, mensaje: null }

interface EstadoInterfaz {
  pantalla: Pantalla
  vista: { tipo: TipoVista; id: string | null }
  claseSeleccionada: string | null
  pestana: PestanaPanel
  origen: Origen
  corrida: Corrida
  /** Hora del último respaldo en localStorage (null si no se pudo guardar). */
  respaldo: Date | null
  /** Profesor seleccionado en la pantalla Profesores. */
  profesorEditado: string | null
  /** Grupo seleccionado en la pantalla Grupos y asignaciones. */
  grupoEditado: string | null
  /** Salón seleccionado en la pantalla Salones. */
  salonEditado: string | null
  /**
   * Copia del proyecto al abrirlo (archivo o ejemplo). Si la app arranca con el respaldo de un
   * ejemplo, es el ejemplo; si no, el respaldo. Restablecer vuelve a ella y "(modificado)" compara
   * contra ella. No se guarda en el JSON; el respaldo la guarda cuando el origen no es un ejemplo.
   */
  proyectoAlAbrir: Proyecto
  /**
   * El proyecto (la misma referencia) tal como estaba al abrirlo o al último Guardar; null si ya había
   * cambios sin guardar al recargar la página. Hay cambios sin guardar si el proyecto actual no es este.
   */
  guardado: Proyecto | null
  /** Semestres vacíos agregados con "Agregar semestre" en el Mapa curricular (solo en la sesión; no cambian el proyecto). */
  semestresVacios: number[]
  irA: (pantalla: Pantalla) => void
  verVista: (tipo: TipoVista, id: string | null) => void
  seleccionarClase: (id: string | null) => void
  setPestana: (pestana: PestanaPanel) => void
  setOrigen: (origen: Origen) => void
  setCorrida: (cambio: Partial<Corrida>) => void
  setRespaldo: (fecha: Date | null) => void
  verProfesor: (id: string | null) => void
  verGrupo: (id: string | null) => void
  verSalon: (id: string | null) => void
  setProyectoAlAbrir: (proyecto: Proyecto) => void
  setGuardado: (proyecto: Proyecto | null) => void
  setSemestresVacios: (semestres: number[]) => void
}

export const useInterfaz = create<EstadoInterfaz>()((set) => ({
  pantalla: 'horarios',
  vista: { tipo: 'grupo', id: null },
  claseSeleccionada: null,
  pestana: 'detalles',
  origen: 'sintetico',
  corrida: CORRIDA_INICIAL,
  respaldo: null,
  profesorEditado: null,
  grupoEditado: null,
  salonEditado: null,
  proyectoAlAbrir: proyectoVacio(),
  guardado: null,
  semestresVacios: [],
  irA: (pantalla) => set({ pantalla }),
  verVista: (tipo, id) => set({ vista: { tipo, id } }),
  seleccionarClase: (id) => set(id ? { claseSeleccionada: id, pestana: 'detalles' } : { claseSeleccionada: null }),
  setPestana: (pestana) => set({ pestana }),
  setOrigen: (origen) => set({ origen }),
  setCorrida: (cambio) => set((e) => ({ corrida: { ...e.corrida, ...cambio } })),
  setRespaldo: (respaldo) => set({ respaldo }),
  verProfesor: (profesorEditado) => set({ profesorEditado }),
  verGrupo: (grupoEditado) => set({ grupoEditado }),
  verSalon: (salonEditado) => set({ salonEditado }),
  setProyectoAlAbrir: (proyectoAlAbrir) => set({ proyectoAlAbrir }),
  setGuardado: (guardado) => set({ guardado }),
  setSemestresVacios: (semestresVacios) => set({ semestresVacios }),
}))
