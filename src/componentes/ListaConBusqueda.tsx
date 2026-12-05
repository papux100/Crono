// Lista de la columna izquierda de las pantallas de datos (Profesores, Salones, Grupos): campo de
// búsqueda por id (o nombre) y la lista con su propio desplazamiento, para cualquier cantidad de elementos.

import { useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { filtrarPorId } from '@/lib/listas'
import { cn } from '@/lib/utils'

interface Props<T extends { id: string }> {
  /** Nombre accesible de la lista, p. ej. "Profesores". */
  etiqueta: string
  items: readonly T[]
  seleccionado: string | null
  onSeleccionar: (id: string) => void
  /** Encabezado sobre la lista (nombres de columnas). */
  encabezado?: ReactNode
  /** Botones arriba del buscador (Agregar, Quitar). */
  acciones?: ReactNode
  /** Contenido de cada fila; `activo` indica si es la seleccionada. */
  fila: (item: T, activo: boolean) => ReactNode
  /** Texto del tooltip de cada fila. */
  titulo?: (item: T) => string | undefined
  /** Texto extra en que también se busca (el nombre de un profesor); con él, "Buscar por id o nombre". */
  textoBusqueda?: (item: T) => string | undefined
}

export function ListaConBusqueda<T extends { id: string }>({
  etiqueta,
  items,
  seleccionado,
  onSeleccionar,
  encabezado,
  acciones,
  fila,
  titulo,
  textoBusqueda,
}: Props<T>) {
  const [texto, setTexto] = useState('')
  const visibles = filtrarPorId(items, texto, textoBusqueda)
  const porQue = textoBusqueda ? 'id o nombre' : 'id'
  return (
    <div className="flex min-h-0 flex-col gap-2 self-start">
      {acciones && <div className="flex flex-wrap gap-1">{acciones}</div>}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder={`Buscar por ${porQue}`}
          aria-label={`Buscar en ${etiqueta.toLowerCase()} por ${porQue}`}
          className="h-8 pl-7 text-sm"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      </div>
      {encabezado && <div className="flex justify-between px-2 text-xs text-muted-foreground">{encabezado}</div>}
      <nav className="max-h-[calc(100svh-13rem)] space-y-0.5 overflow-y-auto pr-1" aria-label={etiqueta}>
        {visibles.map((item) => {
          const activo = item.id === seleccionado
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSeleccionar(item.id)}
              title={titulo?.(item)}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
                activo ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
              )}
            >
              {fila(item, activo)}
            </button>
          )
        })}
        {visibles.length === 0 && (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">{items.length === 0 ? 'Sin elementos.' : `Ningún ${textoBusqueda ? 'id ni nombre' : 'id'} contiene "${texto.trim()}".`}</p>
        )}
      </nav>
      <p className="px-2 text-xs text-muted-foreground">
        {visibles.length === items.length ? `${items.length} en total` : `${visibles.length} de ${items.length}`}
      </p>
    </div>
  )
}
