import type { Componente, Dia } from '@/modelo'

export const NOMBRE_DIA: Record<Dia, string> = {
  lun: 'Lunes',
  mar: 'Martes',
  mie: 'Miércoles',
  jue: 'Jueves',
  vie: 'Viernes',
  sab: 'Sábado',
}

export const NOMBRE_COMPONENTE: Record<Componente, string> = { HC: 'Clase', HL: 'Laboratorio', HT: 'Taller' }

/** Letra del componente como en el horario publicado: C, L o T. */
export const LETRA_COMPONENTE: Record<Componente, string> = { HC: 'C', HL: 'L', HT: 'T' }

export const hora = (h: number) => `${h}:00`

export const rangoHoras = (inicio: number, duracion: number) => `${hora(inicio)}–${hora(inicio + duracion)}`

export const letraSubgrupo = (s: 1 | 2 | undefined) => (s === 1 ? 'A' : s === 2 ? 'B' : '')

export const numero = (n: number, decimales = 0) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
