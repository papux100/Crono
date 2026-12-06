import { create } from 'zustand'
import type { Progreso, ResultadoCorrida } from '@/algoritmo/memetico'
import type { Movimiento } from '@/lib/colocar'
import { PANEL_MAPA_INICIAL, type EstadoPanelMapa } from '@/lib/panel-mapa'
import { proyectoVacio, type Proyecto } from '@/modelo'

// Estado de la interfaz (no se guarda en el JSON del proyecto): pantalla activa, vista de Horarios,
// clase seleccionada, origen del proyecto, la corrida del algoritmo, lo que se edita en cada pantalla
// y la copia del proyecto al abrirlo (para Restablecer y para marcar "(modificado)").

export type Pantalla = 'horarios' | 'evaluacion' | 'ejecutar' | 'profesores' | 'grupos' | 'salones' | 'mapa' | 'restricciones' | 'configuracion'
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

/** Panel derecho de Grupos y asignaciones: el formulario de grupo nuevo o la confirmación de quitar uno. */
export interface PanelGrupos {
  creando: boolean
  quitando: string | null
  /** Grupo al que se agregan materias (formulario en el panel). */
  agregandoMateria: string | null
  /** Materia que se quita de un grupo (confirmación en el panel). */
  quitandoMateria: { grupo: string; materia: string } | null
}

/** Panel derecho de Salones: el formulario de salón nuevo o la baja en confirmación, con el destino de cada fija (null = quitarla). */
export interface PanelSalones {
  agregando: boolean
  quitando: { id: string; elegidos: Record<string, string | null> } | null
}

/** Panel derecho de Restricciones: la restricción abierta (o el formulario de una nueva) y si se confirma quitarla. */
export interface PanelRestricciones {
  abierta: { modo: 'editar'; id: string } | { modo: 'agregar' } | null
  quitando: boolean
}

export const PANEL_RESTRICCIONES_INICIAL: PanelRestricciones = { abierta: null, quitando: false }
export const PANEL_GRUPOS_INICIAL: PanelGrupos = { creando: false, quitando: null, agregandoMateria: null, quitandoMateria: null }
export const PANEL_SALONES_INICIAL: PanelSalones = { agregando: false, quitando: null }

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
  /** Lo que muestra el panel derecho en Mapa curricular, Grupos y asignaciones, Salones y Restricciones (solo en la sesión). */
  panelMapa: EstadoPanelMapa
  panelGrupos: PanelGrupos
  panelSalones: PanelSalones
  panelRestricciones: PanelRestricciones
  /** Horarios, modo de clic: el bloque o la clase que se coloca con el siguiente clic en una casilla. */
  colocando: Movimiento | null
  /** Horarios: lo que se arrastra (el `dataTransfer` no se puede leer en `dragover`). */
  arrastre: Movimiento | null
  /** Horarios: "Ver todos" en los bloques por asignar. */
  porAsignarTodos: boolean
  /** Horarios: aviso del salón de la última clase colocada o movida (ocupado, ninguno cumple). */
  avisoColocar: string | null
  /** Pantallas chicas: el menú izquierdo (debajo de lg) y el panel derecho (debajo de xl) son cajones. */
  menuAbierto: boolean
  panelAbierto: boolean
  setMenuAbierto: (abierto: boolean) => void
  setPanelAbierto: (abierto: boolean) => void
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
  /** Cambian lo que muestra el panel; si abren algo, pasan a la pestaña Detalles. */
  setPanelMapa: (panel: EstadoPanelMapa) => void
  setPanelGrupos: (panel: PanelGrupos) => void
  setPanelSalones: (panel: PanelSalones) => void
  setPanelRestricciones: (panel: PanelRestricciones) => void
  setColocando: (mov: Movimiento | null) => void
  setArrastre: (mov: Movimiento | null) => void
  setPorAsignarTodos: (todos: boolean) => void
  setAvisoColocar: (aviso: string | null) => void
  /** Cierra los formularios y confirmaciones del panel y el acomodo a mano de Horarios (al abrir otro proyecto). */
  limpiarPaneles: () => void
}

// Al abrir un formulario en el panel, se muestra la pestaña Detalles y, en pantallas chicas, se abre el
// cajón del panel; al cerrarlo (guardar, cancelar), el cajón también se cierra.
const pestanaAlAbrir = (abre: boolean) => (abre ? { pestana: 'detalles' as const, panelAbierto: true } : { panelAbierto: false })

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
  panelMapa: PANEL_MAPA_INICIAL,
  panelGrupos: PANEL_GRUPOS_INICIAL,
  panelSalones: PANEL_SALONES_INICIAL,
  panelRestricciones: PANEL_RESTRICCIONES_INICIAL,
  colocando: null,
  arrastre: null,
  porAsignarTodos: false,
  avisoColocar: null,
  menuAbierto: false,
  panelAbierto: false,
  setMenuAbierto: (menuAbierto) => set({ menuAbierto }),
  setPanelAbierto: (panelAbierto) => set({ panelAbierto }),
  irA: (pantalla) => set({ pantalla, menuAbierto: false, panelAbierto: false }),
  verVista: (tipo, id) => set({ vista: { tipo, id } }),
  seleccionarClase: (id) => set(id ? { claseSeleccionada: id, pestana: 'detalles', panelAbierto: true } : { claseSeleccionada: null }),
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
  setPanelMapa: (panelMapa) => set({ panelMapa, ...pestanaAlAbrir(!!panelMapa.abierta) }),
  setPanelGrupos: (panelGrupos) => set({ panelGrupos, ...pestanaAlAbrir(panelGrupos.creando || !!panelGrupos.quitando || !!panelGrupos.agregandoMateria || !!panelGrupos.quitandoMateria) }),
  setPanelSalones: (panelSalones) => set({ panelSalones, ...pestanaAlAbrir(panelSalones.agregando || !!panelSalones.quitando) }),
  setPanelRestricciones: (panelRestricciones) => set({ panelRestricciones, ...pestanaAlAbrir(!!panelRestricciones.abierta) }),
  // Colocar con clic: el cajón del panel se cierra para dejar ver la cuadrícula.
  setColocando: (colocando) => set(colocando ? { colocando, panelAbierto: false } : { colocando }),
  // Arrastrar también cierra el cajón: su fondo oscuro tapa la cuadrícula y no dejaría soltar. Llega en el
  // turno siguiente al dragstart (`empezarArrastre`), así que cerrarlo no cancela el arrastre. Desde xl el
  // panel no es cajón y sigue a la vista, con su zona para regresar clases.
  setArrastre: (arrastre) => set(arrastre ? { arrastre, panelAbierto: false } : { arrastre }),
  setPorAsignarTodos: (porAsignarTodos) => set({ porAsignarTodos }),
  setAvisoColocar: (avisoColocar) => set({ avisoColocar }),
  limpiarPaneles: () =>
    set({
      panelMapa: PANEL_MAPA_INICIAL,
      panelGrupos: PANEL_GRUPOS_INICIAL,
      panelSalones: PANEL_SALONES_INICIAL,
      panelRestricciones: PANEL_RESTRICCIONES_INICIAL,
      colocando: null,
      arrastre: null,
      porAsignarTodos: false,
      avisoColocar: null,
    }),
}))
