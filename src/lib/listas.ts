// Búsqueda por id en las listas de las pantallas de datos (Profesores, Salones, Grupos).
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

/** Los elementos cuyo id contiene el texto, sin distinguir mayúsculas. Texto vacío: todos. */
export function filtrarPorId<T extends { id: string }>(items: readonly T[], texto: string): T[] {
  const buscado = texto.trim().toLocaleLowerCase('es')
  if (!buscado) return [...items]
  return items.filter((x) => x.id.toLocaleLowerCase('es').includes(buscado))
}
