// Cuadrícula semanal reutilizable: columnas por día, filas por hora. Recibe los bloques ya armados
// (texto, color, carril) y las casillas sombreadas, así sirve para las vistas por grupo, profesor y
// salón, y después para la edición manual.
//
// Colores (docs/contexto.md, sección 6): blanco disponible, gris rayado restricción, rojo no
// disponible u ocupado, ámbar prefiere no, color de la materia en las clases, borde rojo si la
// clase tiene una violación dura y alfiler si es fija.

import { useMemo } from 'react'
import { Pin } from 'lucide-react'
import { NOMBRE_DIA, hora } from '@/lib/formato'
import { cn } from '@/lib/utils'
import type { Dia } from '@/modelo'
import { acomodarBloques, type Carril } from './acomodo'

export interface ColorBloque {
  fondo: string
  borde: string
  texto: string
}

export interface BloqueCuadricula {
  id: string
  dia: Dia
  inicio: number
  duracion: number
  carril: Carril
  color: ColorBloque
  titulo: string
  /** Nombre completo para el tooltip, p. ej. "931 · Matemáticas Discretas L · A". */
  nombre: string
  /** Letra del componente: C, L o T. */
  etiqueta: string
  /** A o B en la esquina del bloque; vacío si no es subgrupo. */
  subgrupo: string
  detalle: string
  choque: boolean
  fija: boolean
}

export type TipoSombra = 'restriccion' | 'ocupado' | 'prefiereNo'

export interface SombraCuadricula {
  dia: Dia
  hora: number
  tipo: TipoSombra
  titulo: string
}

interface Props {
  dias: readonly Dia[]
  horaInicio: number
  horaFin: number
  bloques: readonly BloqueCuadricula[]
  sombras?: readonly SombraCuadricula[]
  seleccionado?: string | null
  onSeleccionar?: (id: string) => void
}

const ALTO_HORA = 56

const ESTILO_SOMBRA: Record<TipoSombra, React.CSSProperties> = {
  restriccion: {
    backgroundColor: 'rgb(0 0 0 / 0.03)',
    backgroundImage: 'repeating-linear-gradient(135deg, rgb(0 0 0 / 0.12) 0 2px, transparent 2px 9px)',
  },
  ocupado: { backgroundColor: 'rgb(239 68 68 / 0.18)' },
  prefiereNo: { backgroundColor: 'rgb(245 158 11 / 0.2)' },
}

export function Cuadricula({ dias, horaInicio, horaFin, bloques, sombras = [], seleccionado, onSeleccionar }: Props) {
  // El rango se amplía si hay bloques fuera del horario (p. ej. la clase virtual fija de 21 a 23).
  const desde = Math.min(horaInicio, ...bloques.map((b) => b.inicio))
  const hasta = Math.max(horaFin, ...bloques.map((b) => b.inicio + b.duracion))
  const horas = Array.from({ length: hasta - desde }, (_, i) => desde + i)

  const acomodados = useMemo(() => {
    const porId = new Map(bloques.map((b) => [b.id, b]))
    return acomodarBloques(
      bloques.filter((b) => dias.includes(b.dia)).map((b) => ({ id: b.id, dia: dias.indexOf(b.dia), inicio: b.inicio, fin: b.inicio + b.duracion, carril: b.carril })),
    ).map((a) => ({ ...a, bloque: porId.get(a.id)! }))
  }, [bloques, dias])

  return (
    <div
      className="grid min-w-[44rem] rounded-md border text-xs"
      style={{ gridTemplateColumns: `3.5rem repeat(${dias.length}, minmax(0, 1fr))` }}
    >
      <div className="border-b bg-muted/40" />
      {dias.map((d) => (
        <div key={d} className="border-b border-l bg-muted/40 py-1.5 text-center font-medium">
          {NOMBRE_DIA[d]}
        </div>
      ))}

      {/* Columna de horas */}
      <div className="relative" style={{ height: horas.length * ALTO_HORA }}>
        {horas.map((h, i) => (
          <div
            key={h}
            className={cn('absolute right-1 -translate-y-0 text-muted-foreground', (h < horaInicio || h >= horaFin) && 'opacity-50')}
            style={{ top: i * ALTO_HORA + 2 }}
          >
            {hora(h)}
          </div>
        ))}
      </div>

      {dias.map((d, columna) => (
        <div key={d} className="relative border-l" style={{ height: horas.length * ALTO_HORA }}>
          {horas.map((h, i) => {
            const sombra = sombras.filter((s) => s.dia === d && s.hora === h)
            const fuera = h < horaInicio || h >= horaFin
            return (
              <div
                key={h}
                className={cn('absolute inset-x-0 border-b border-dashed', fuera && 'bg-muted/60')}
                style={{ top: i * ALTO_HORA, height: ALTO_HORA, ...(sombra[0] ? ESTILO_SOMBRA[sombra[0].tipo] : {}) }}
                title={sombra.map((s) => s.titulo).join('\n') || undefined}
              />
            )
          })}
          {acomodados
            .filter((a) => a.dia === columna)
            .map(({ bloque: b, izquierda, ancho }) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSeleccionar?.(b.id)}
                title={`${b.nombre}\n${b.detalle}`}
                className={cn(
                  'absolute overflow-hidden rounded-sm border-l-4 px-1 py-0.5 text-left leading-tight shadow-xs transition-shadow hover:shadow-md',
                  b.choque && 'ring-2 ring-red-600 ring-inset',
                  seleccionado === b.id && 'outline-2 outline-offset-1 outline-primary',
                )}
                style={{
                  top: (b.inicio - desde) * ALTO_HORA + 1,
                  height: b.duracion * ALTO_HORA - 2,
                  left: `calc(${izquierda * 100}% + 2px)`,
                  width: `calc(${ancho * 100}% - 4px)`,
                  backgroundColor: b.color.fondo,
                  borderLeftColor: b.color.borde,
                  color: b.color.texto,
                }}
              >
                <div className="flex items-start gap-1">
                  <span className="line-clamp-2 font-medium">{b.titulo}</span>
                  <span className="ml-auto flex shrink-0 items-center gap-0.5">
                    {b.fija && <Pin className="size-3" />}
                    {b.subgrupo && (
                      <span className="rounded-sm bg-white/80 px-1 text-[10px] font-bold leading-4" aria-label={`Subgrupo ${b.subgrupo}`}>
                        {b.subgrupo}
                      </span>
                    )}
                  </span>
                </div>
                <div className="truncate opacity-80">
                  {b.etiqueta} · {b.detalle}
                </div>
              </button>
            ))}
        </div>
      ))}
    </div>
  )
}

/** Leyenda de los colores de la cuadrícula. */
export function LeyendaCuadricula({ tipos }: { tipos: readonly TipoSombra[] }) {
  const nombres: Record<TipoSombra, string> = { restriccion: 'Restricción obligatoria', ocupado: 'No disponible u ocupado', prefiereNo: 'Prefiere no' }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {tipos.map((t) => (
        <span key={t} className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm border" style={ESTILO_SOMBRA[t]} />
          {nombres[t]}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-3 rounded-sm ring-2 ring-red-600 ring-inset" />
        Violación dura
      </span>
      <span className="flex items-center gap-1.5">
        <Pin className="size-3" />
        Fija
      </span>
      <span className="flex items-center gap-1.5">
        <span className="rounded-sm border bg-white px-1 text-[10px] font-bold leading-4">A</span>
        Subgrupo (a media columna en la vista por grupo)
      </span>
    </div>
  )
}
