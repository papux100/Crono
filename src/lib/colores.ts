import type { ColorBloque } from '@/componentes/cuadricula/Cuadricula'

// Los colores de las tarjetas de clase llevan su versión clara y su versión oscura con `light-dark()`:
// el navegador elige según `color-scheme`, que `index.css` pone en `light` o en `dark` (clase `.dark`
// en el `<html>`). Así la cuadrícula no necesita saber el tema.

const claroOscuro = (claro: string, oscuro: string) => `light-dark(${claro}, ${oscuro})`

/**
 * Color estable por materia: el tono sale del lugar de la materia en el proyecto, girando el ángulo
 * dorado, para que materias vecinas queden con tonos lejanos. En oscuro, fondo oscuro del mismo tono
 * con texto claro.
 */
export function colorMateria(indice: number): ColorBloque {
  const tono = Math.round((indice * 137.508) % 360)
  return {
    fondo: claroOscuro(`hsl(${tono} 75% 92%)`, `hsl(${tono} 35% 22%)`),
    borde: claroOscuro(`hsl(${tono} 60% 45%)`, `hsl(${tono} 65% 60%)`),
    texto: claroOscuro(`hsl(${tono} 50% 22%)`, `hsl(${tono} 70% 88%)`),
  }
}

/** Azul de las clases en las cuadrículas de Profesores y Salones. */
export const AZUL_CLASE: ColorBloque = {
  fondo: claroOscuro('hsl(214 95% 90%)', 'hsl(217 45% 24%)'),
  borde: claroOscuro('hsl(217 91% 50%)', 'hsl(213 90% 62%)'),
  texto: claroOscuro('hsl(222 70% 25%)', 'hsl(214 90% 88%)'),
}

/** Vista previa del pincel Borrar: casi blanco en claro, casi negro en oscuro. */
export const VISTA_BORRAR = claroOscuro('rgb(255 255 255 / 0.9)', 'rgb(10 10 10 / 0.85)')
