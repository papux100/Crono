// Mensajes entre la interfaz y el Worker del algoritmo.

import type { Progreso, ResultadoCorrida } from '@/algoritmo/memetico'
import type { Proyecto } from '@/modelo'

export type MensajeAlWorker = { tipo: 'iniciar'; proyecto: Proyecto } | { tipo: 'cancelar' }

export type MensajeDelWorker =
  /** Puntos nuevos para la gráfica (solo las generaciones en que mejora el mejor) y la última generación. */
  | { tipo: 'progreso'; puntos: Progreso[]; ultimo: Progreso }
  | { tipo: 'fin'; resultado: ResultadoCorrida }
  | { tipo: 'error'; mensaje: string }
