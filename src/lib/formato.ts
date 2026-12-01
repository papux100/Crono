import type { Componente, Dia } from '@/modelo'

export { LETRA_COMPONENTE, letraSubgrupo, nombreClase } from '@/modelo'

export const NOMBRE_DIA: Record<Dia, string> = {
  lun: 'Lunes',
  mar: 'Martes',
  mie: 'Miércoles',
  jue: 'Jueves',
  vie: 'Viernes',
  sab: 'Sábado',
}

export const NOMBRE_COMPONENTE: Record<Componente, string> = { HC: 'Clase', HL: 'Laboratorio', HT: 'Taller' }

export const hora = (h: number) => `${h}:00`

export const rangoHoras = (inicio: number, duracion: number) => `${hora(inicio)}–${hora(inicio + duracion)}`

export const numero = (n: number, decimales = 0) =>
  n.toLocaleString('es-MX', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
