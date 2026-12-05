// Ids únicos (docs/contexto.md, sección 6), en funciones puras:
// - `validarIdNuevo` revisa el id que escribe el usuario al crear algo (un salón, por ejemplo);
// - `revisarIds` busca ids repetidos en un proyecto abierto, y se suma a la validación previa de
//   Ejecutar (un id repetido confunde a la aptitud, que traduce ids a índices).
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Proyecto } from '../modelo/index.ts'

/**
 * Id generado de un nombre: slug sin acentos, en minúsculas y con guiones, único sin distinguir
 * mayúsculas (base, base-2, base-3…). Con un nombre sin letras ni números usa `porDefecto`.
 */
export function slugUnico(nombre: string, existentes: readonly string[], porDefecto: string): string {
  const base =
    nombre
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || porDefecto
  const usados = new Set(existentes.map((x) => x.toLowerCase()))
  if (!usados.has(base)) return base
  for (let n = 2; ; n++) if (!usados.has(`${base}-${n}`)) return `${base}-${n}`
}

/**
 * Error del id nuevo, o null si sirve: no vacío, sin espacios al inicio ni al final, y distinto de
 * los existentes sin distinguir mayúsculas (E45-301 y e45-301 se confunden a la vista).
 */
export function validarIdNuevo(texto: string, existentes: readonly string[]): string | null {
  if (texto.trim() === '') return 'Escribe un id.'
  if (texto !== texto.trim()) return 'El id no puede empezar ni terminar con espacios.'
  const igual = existentes.find((e) => e.toLocaleLowerCase('es') === texto.toLocaleLowerCase('es'))
  if (igual !== undefined) return `Ya existe ${igual}.`
  return null
}

/** Mismo formato que `Hallazgo` de `factibilidad.ts`, con su propia regla. */
export interface HallazgoId {
  nivel: 'error'
  regla: 'idRepetido'
  mensaje: string
}

const SECCIONES = [
  ['materias', 'materias'],
  ['grupos', 'grupos'],
  ['profesores', 'profesores'],
  ['salones', 'salones'],
  ['restricciones', 'restricciones'],
  ['horario', 'clases del horario'],
] as const

/** Un error por id repetido (exacto) en cada sección del proyecto. */
export function revisarIds(proyecto: Proyecto): HallazgoId[] {
  const hallazgos: HallazgoId[] = []
  for (const [seccion, nombre] of SECCIONES) {
    const cuenta = new Map<string, number>()
    for (const { id } of proyecto[seccion]) cuenta.set(id, (cuenta.get(id) ?? 0) + 1)
    for (const [id, n] of cuenta) {
      if (n > 1) hallazgos.push({ nivel: 'error', regla: 'idRepetido', mensaje: `Hay ${n} ${nombre} con el id "${id}": cada id debe ser único.` })
    }
  }
  return hallazgos
}
