// Búsqueda por id (o nombre) en las listas de las pantallas de datos (Profesores, Salones, Grupos).
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

/**
 * Los elementos cuyo id (o texto extra, como el nombre de un profesor) contiene el texto buscado, sin
 * distinguir mayúsculas. Texto vacío: todos.
 */
export function filtrarPorId<T extends { id: string }>(items: readonly T[], texto: string, extra?: (item: T) => string | undefined): T[] {
  const buscado = texto.trim().toLocaleLowerCase('es')
  if (!buscado) return [...items]
  const contiene = (s: string | undefined) => !!s && s.toLocaleLowerCase('es').includes(buscado)
  return items.filter((x) => contiene(x.id) || contiene(extra?.(x)))
}
