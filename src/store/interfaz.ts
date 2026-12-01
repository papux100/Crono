import { create } from 'zustand'
import type { Progreso, ResultadoCorrida } from '@/algoritmo/memetico'

// Estado de la interfaz (no se guarda en el JSON del proyecto): pantalla activa, vista de Horarios,
// clase seleccionada, origen del proyecto y la corrida del algoritmo.

export type Pantalla = 'horarios' | 'evaluacion' | 'ejecutar'
export type TipoVista = 'grupo' | 'profesor' | 'salon'
export type PestanaPanel = 'detalles' | 'algoritmo'

/**
 * De dónde salió el proyecto. Con 'publicado' (datos/horario-real.json) la evaluación excluye las
 * reglas de profesor y horasSinCubrir.
 */
export type Origen = 'sintetico' | 'publicado' | 'archivo' | 'corrida'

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
  irA: (pantalla: Pantalla) => void
  verVista: (tipo: TipoVista, id: string | null) => void
  seleccionarClase: (id: string | null) => void
  setPestana: (pestana: PestanaPanel) => void
  setOrigen: (origen: Origen) => void
  setCorrida: (cambio: Partial<Corrida>) => void
  setRespaldo: (fecha: Date | null) => void
}

export const useInterfaz = create<EstadoInterfaz>()((set) => ({
  pantalla: 'horarios',
  vista: { tipo: 'grupo', id: null },
  claseSeleccionada: null,
  pestana: 'detalles',
  origen: 'sintetico',
  corrida: CORRIDA_INICIAL,
  respaldo: null,
  irA: (pantalla) => set({ pantalla }),
  verVista: (tipo, id) => set({ vista: { tipo, id } }),
  seleccionarClase: (id) => set(id ? { claseSeleccionada: id, pestana: 'detalles' } : { claseSeleccionada: null }),
  setPestana: (pestana) => set({ pestana }),
  setOrigen: (origen) => set({ origen }),
  setCorrida: (cambio) => set((e) => ({ corrida: { ...e.corrida, ...cambio } })),
  setRespaldo: (respaldo) => set({ respaldo }),
}))
