import type { ColorBloque } from '@/componentes/cuadricula/Cuadricula'

/**
 * Color estable por materia: el tono sale del lugar de la materia en el proyecto, girando el ángulo
 * dorado, para que materias vecinas queden con tonos lejanos.
 */
export function colorMateria(indice: number): ColorBloque {
  const tono = Math.round((indice * 137.508) % 360)
  return {
    fondo: `hsl(${tono} 75% 92%)`,
    borde: `hsl(${tono} 60% 45%)`,
    texto: `hsl(${tono} 50% 22%)`,
  }
}
