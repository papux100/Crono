// Cuadrícula semanal reutilizable: columnas por día, filas por hora. Recibe los bloques ya armados
// (texto, color, carril) y las casillas sombreadas, así sirve para las vistas por grupo, profesor y
// salón, para pintar la disponibilidad en la pantalla Profesores (prop `pintar`) y para acomodar clases
// a mano en Horarios (prop `acomodar`).
//
// Colores (docs/contexto.md, sección 6): blanco disponible, gris rayado restricción, rojo no
// disponible u ocupado, ámbar prefiere no, color de la materia en las clases, borde rojo si la
// clase tiene una violación dura, y candado y contorno punteado si es fija.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import { NOMBRE_DIA, hora } from '@/lib/formato'
import { casillasColumna, casillasFila, casillasRectangulo } from '@/lib/pincel'
import { cn } from '@/lib/utils'
import type { Casilla, Dia } from '@/modelo'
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
  /** Segunda línea de la tarjeta, con el profesor por su nombre si tiene ("E45-301 · Ana"). */
  detalle: string
  /** El mismo detalle con el id del profesor ("E45-301 · P05 · Ana"), para el title. */
  detalleCompleto?: string
  choque: boolean
  fija: boolean
}

/** restriccionAlgunos: restricción obligatoria solo para algunos grupos (rayado más claro, en Restricciones). */
export type TipoSombra = 'restriccion' | 'restriccionAlgunos' | 'ocupado' | 'prefiereNo'

export interface SombraCuadricula {
  dia: Dia
  hora: number
  tipo: TipoSombra
  titulo: string
}

/**
 * Modo de pintar (pantalla Profesores): clic o arrastre en rectángulo sobre las casillas del horario
 * configurado, y clic en el encabezado de un día o en una hora para la columna o la fila completa.
 * Los bloques de clase se ven encima pero no reciben eventos, así se puede pintar debajo.
 */
export interface PintarCuadricula {
  /** Se llama una vez por clic, arrastre o encabezado, con las casillas que tocó. */
  onPintar: (casillas: Casilla[]) => void
  /** Color de la vista previa mientras se arrastra. */
  colorVista: string
  deshabilitado?: boolean
}

/**
 * Acomodar clases a mano (Horarios): clic en una casilla, soltar algo en ella y arrastrar las clases.
 * Mientras se coloca o se mueve algo, cada casilla de inicio se pinta en verde (`ok`) o en rojo
 * (`choque`), con `data-estado`; donde el bloque se sale del horario (`fuera`) no se puede soltar.
 */
export interface AcomodarCuadricula {
  /** Estado de cada casilla de inicio ("lun-7") mientras se coloca o se mueve algo; null si no. */
  estados: ReadonlyMap<string, 'ok' | 'choque' | 'fuera'> | null
  /** Clic en una casilla del horario configurado. */
  onCasilla: (dia: Dia, hora: number) => void
  /** Se soltó lo que se arrastra en una casilla (donde cabe). */
  onSoltar: (dia: Dia, hora: number) => void
  /** Empieza a arrastrarse una clase de la cuadrícula. */
  onArrastrarClase: (id: string) => void
  /** Terminó el arrastre (se haya soltado o no). */
  onTerminarArrastre: () => void
  deshabilitado?: boolean
}

interface Arrastre {
  desde: Casilla
  hasta: Casilla
}

interface Props {
  dias: readonly Dia[]
  horaInicio: number
  horaFin: number
  bloques: readonly BloqueCuadricula[]
  sombras?: readonly SombraCuadricula[]
  seleccionado?: string | null
  onSeleccionar?: (id: string) => void
  pintar?: PintarCuadricula
  acomodar?: AcomodarCuadricula
}

const ALTO_HORA = 56

const ESTILO_ACOMODO = {
  ok: 'bg-emerald-500/25 ring-1 ring-inset ring-emerald-600/50 dark:bg-emerald-400/25 dark:ring-emerald-400/60',
  choque: 'bg-red-500/20 ring-1 ring-inset ring-red-600/50 dark:bg-red-500/30 dark:ring-red-400/60',
} as const

// Sombras en claro y en oscuro con `light-dark()` (ver `src/lib/colores.ts`): en oscuro, el rayado es
// blanco translúcido y "ocupado" y "prefiere no" llevan un poco más de color.
const ESTILO_SOMBRA: Record<TipoSombra, React.CSSProperties> = {
  restriccion: {
    backgroundColor: 'light-dark(rgb(0 0 0 / 0.03), rgb(255 255 255 / 0.03))',
    backgroundImage: 'repeating-linear-gradient(135deg, light-dark(rgb(0 0 0 / 0.12), rgb(255 255 255 / 0.16)) 0 2px, transparent 2px 9px)',
  },
  restriccionAlgunos: {
    backgroundImage: 'repeating-linear-gradient(135deg, light-dark(rgb(0 0 0 / 0.06), rgb(255 255 255 / 0.08)) 0 2px, transparent 2px 14px)',
  },
  ocupado: { backgroundColor: 'light-dark(rgb(239 68 68 / 0.18), rgb(239 68 68 / 0.28))' },
  prefiereNo: { backgroundColor: 'light-dark(rgb(245 158 11 / 0.2), rgb(245 158 11 / 0.3))' },
}

export function Cuadricula({ dias, horaInicio, horaFin, bloques, sombras = [], seleccionado, onSeleccionar, pintar, acomodar }: Props) {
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

  // Arrastre para pintar. Los listeners de window se ponen solo mientras se arrastra y se quitan al
  // soltar, al cancelar el puntero o al desmontar. Leen las props más recientes desde una referencia.
  const activo = !!pintar && !pintar.deshabilitado
  const [arrastre, setArrastre] = useState<Arrastre | null>(null)
  const ultimo = useRef({ arrastre, pintar, dias, horaInicio, horaFin })
  useEffect(() => {
    ultimo.current = { arrastre, pintar, dias, horaInicio, horaFin }
  })
  const arrastrando = arrastre !== null
  useEffect(() => {
    if (!arrastrando) return
    const terminar = (e: PointerEvent) => {
      const u = ultimo.current
      setArrastre(null)
      if (e.type !== 'pointerup' || !u.arrastre || !u.pintar || u.pintar.deshabilitado) return
      const casillas = casillasRectangulo(u.dias, u.horaInicio, u.horaFin, u.arrastre.desde, u.arrastre.hasta)
      if (casillas.length) u.pintar.onPintar(casillas)
    }
    window.addEventListener('pointerup', terminar)
    window.addEventListener('pointercancel', terminar)
    return () => {
      window.removeEventListener('pointerup', terminar)
      window.removeEventListener('pointercancel', terminar)
    }
  }, [arrastrando])
  const vistaPrevia = useMemo(() => {
    if (!activo || !arrastre) return new Set<string>()
    return new Set(casillasRectangulo(dias, horaInicio, horaFin, arrastre.desde, arrastre.hasta).map(([d, h]) => `${d}:${h}`))
  }, [activo, arrastre, dias, horaInicio, horaFin])

  // Acomodar: con algo por colocar o arrastrándose (`estados`), los bloques dejan pasar los clics y el
  // soltar a la casilla de abajo.
  const acomodando = !!acomodar && !acomodar.deshabilitado
  const estados = acomodando ? acomodar.estados : null

  // En pantallas angostas la cuadrícula conserva su ancho mínimo y se desplaza de lado dentro de su caja.
  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-[44rem] rounded-md border text-xs"
        style={{ gridTemplateColumns: `3.5rem repeat(${dias.length}, minmax(0, 1fr))` }}
      >
        <div className="border-b bg-muted/40" />
        {dias.map((d) =>
          pintar ? (
            <button
              key={d}
              type="button"
              disabled={!activo}
              onClick={() => pintar.onPintar(casillasColumna(d, horaInicio, horaFin))}
              title={activo ? `Pintar todo el ${NOMBRE_DIA[d].toLowerCase()}` : undefined}
              className="border-b border-l bg-muted/40 py-1.5 text-center font-medium enabled:hover:bg-accent disabled:cursor-default"
            >
              {NOMBRE_DIA[d]}
            </button>
          ) : (
            <div key={d} className="border-b border-l bg-muted/40 py-1.5 text-center font-medium">
              {NOMBRE_DIA[d]}
            </div>
          ),
        )}

        {/* Columna de horas */}
        <div className="relative" style={{ height: horas.length * ALTO_HORA }}>
          {horas.map((h, i) => {
            const fuera = h < horaInicio || h >= horaFin
            return pintar && !fuera ? (
              <button
                key={h}
                type="button"
                disabled={!activo}
                onClick={() => pintar.onPintar(casillasFila(dias, h))}
                title={activo ? `Pintar las ${hora(h)} en todos los días` : undefined}
                className="absolute inset-x-0 pt-0.5 pr-1 text-right text-muted-foreground enabled:hover:bg-accent disabled:cursor-default"
                style={{ top: i * ALTO_HORA, height: ALTO_HORA }}
              >
                <span className="block">{hora(h)}</span>
              </button>
            ) : (
              <div key={h} className={cn('absolute right-1 -translate-y-0 text-muted-foreground', fuera && 'opacity-50')} style={{ top: i * ALTO_HORA + 2 }}>
                {hora(h)}
              </div>
            )
          })}
        </div>

        {dias.map((d, columna) => (
          <div key={d} className="relative border-l" style={{ height: horas.length * ALTO_HORA }}>
            {horas.map((h, i) => {
              const sombra = sombras.filter((s) => s.dia === d && s.hora === h)
              const fuera = h < horaInicio || h >= horaFin
              const pintable = activo && !fuera
              const estado = estados && !fuera ? (estados.get(`${d}-${h}`) ?? 'fuera') : undefined
              const soltable = acomodando && (estado === 'ok' || estado === 'choque')
              return (
                <div
                  key={h}
                  className={cn(
                    'absolute inset-x-0 border-b border-dashed',
                    fuera && 'bg-muted/60',
                    pintable && 'cursor-crosshair select-none',
                    soltable && 'cursor-pointer',
                  )}
                  style={{ top: i * ALTO_HORA, height: ALTO_HORA, ...(sombra[0] ? ESTILO_SOMBRA[sombra[0].tipo] : {}) }}
                  title={sombra.map((s) => s.titulo).join('\n') || undefined}
                  data-sombra={sombra[0]?.tipo}
                  data-casilla={`${d}-${h}`}
                  data-estado={estado}
                  onClick={acomodando && !fuera ? () => acomodar.onCasilla(d, h) : undefined}
                  onDragOver={
                    soltable
                      ? (e) => {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                        }
                      : undefined
                  }
                  onDrop={
                    soltable
                      ? (e) => {
                          e.preventDefault()
                          acomodar.onSoltar(d, h)
                        }
                      : undefined
                  }
                  onPointerDown={
                    pintable
                      ? (e) => {
                          if (e.button !== 0) return
                          e.preventDefault()
                          setArrastre({ desde: [d, h], hasta: [d, h] })
                        }
                      : undefined
                  }
                  onPointerEnter={pintable && arrastre ? () => setArrastre({ desde: arrastre.desde, hasta: [d, h] }) : undefined}
                >
                  {(estado === 'ok' || estado === 'choque') && <div className={cn('pointer-events-none absolute inset-0.5 rounded-sm', ESTILO_ACOMODO[estado])} />}
                  {vistaPrevia.has(`${d}:${h}`) && (
                    <div
                      className="pointer-events-none absolute inset-0.5 rounded-sm opacity-70 ring-2 ring-inset ring-foreground/40"
                      style={{ backgroundColor: pintar?.colorVista }}
                    />
                  )}
                </div>
              )
            })}
            {acomodados
              .filter((a) => a.dia === columna)
              .map(({ bloque: b, izquierda, ancho }) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSeleccionar?.(b.id)}
                  title={`${b.nombre}\n${b.detalleCompleto ?? b.detalle}`}
                  tabIndex={pintar ? -1 : undefined}
                  draggable={acomodando || undefined}
                  onDragStart={
                    acomodando
                      ? (e) => {
                          e.dataTransfer.setData('text/plain', b.id)
                          e.dataTransfer.effectAllowed = 'move'
                          acomodar.onArrastrarClase(b.id)
                        }
                      : undefined
                  }
                  onDragEnd={acomodando ? () => acomodar.onTerminarArrastre() : undefined}
                  className={cn(
                    'absolute overflow-hidden rounded-sm border-l-4 px-1 py-0.5 text-left leading-tight shadow-xs transition-shadow hover:shadow-md',
                    pintar && 'pointer-events-none opacity-85',
                    estados && 'pointer-events-none opacity-60',
                    b.choque && 'ring-2 ring-red-600 ring-inset dark:ring-red-500',
                    b.fija && 'border-y border-r border-dashed border-current [border-left-style:solid]',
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
                      {b.fija && <Lock className="size-3" aria-label="Fija" />}
                      {b.subgrupo && (
                        <span className="rounded-sm bg-white/80 px-1 text-[10px] font-bold leading-4 dark:bg-black/40" aria-label={`Subgrupo ${b.subgrupo}`}>
                          {b.subgrupo}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className={cn('opacity-80', b.duracion >= 2 ? 'line-clamp-2 break-words' : 'truncate')}>
                    {b.etiqueta} · {b.detalle}
                  </div>
                </button>
              ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Leyenda de los colores de la cuadrícula. */
export function LeyendaCuadricula({ tipos }: { tipos: readonly TipoSombra[] }) {
  const nombres: Record<TipoSombra, string> = {
    restriccion: 'Restricción obligatoria',
    restriccionAlgunos: 'Solo para algunos grupos',
    ocupado: 'No disponible u ocupado',
    prefiereNo: 'Prefiere no',
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {tipos.map((t) => (
        <span key={t} className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm border" style={ESTILO_SOMBRA[t]} />
          {nombres[t]}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="inline-block size-3 rounded-sm ring-2 ring-red-600 ring-inset dark:ring-red-500" />
        Violación dura
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-flex size-4 items-center justify-center rounded-sm border border-dashed border-foreground/60">
          <Lock className="size-2.5" />
        </span>
        Fija (el algoritmo no la mueve)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="rounded-sm border bg-white/80 px-1 text-[10px] font-bold leading-4 dark:bg-black/40">A</span>
        Subgrupo (a media columna en la vista por grupo)
      </span>
    </div>
  )
}
