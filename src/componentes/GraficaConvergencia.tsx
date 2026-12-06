// Mejor aptitud por generación. Duras y blandas tienen escalas muy distintas, así que van en dos
// gráficas pequeñas lado a lado (nunca un doble eje). Cada una tiene una sola serie: el título la
// nombra y no lleva leyenda. Línea escalonada: el mejor solo cambia cuando mejora.

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Progreso } from '@/algoritmo/memetico'
import { numero } from '@/lib/formato'
import { useOscuro } from '@/store/preferencias'

// Colores de la gráfica en claro y en oscuro (Recharts los pone como atributos SVG: se eligen aquí).
const COLORES = {
  claro: { SERIE: '#257de0', TINTA_SECUNDARIA: '#666666', REJILLA: '#e5e5e5' },
  oscuro: { SERIE: '#5b9ff0', TINTA_SECUNDARIA: '#a3a3a3', REJILLA: '#333333' },
}

interface Punto {
  generacion: number
  duras: number
  blandas: number
}

function Grafica({ datos, clave, titulo, unidad }: { datos: Punto[]; clave: 'duras' | 'blandas'; titulo: string; unidad: string }) {
  const { SERIE, TINTA_SECUNDARIA, REJILLA } = COLORES[useOscuro() ? 'oscuro' : 'claro']
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-sm font-medium">{titulo}</figcaption>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={datos} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={REJILLA} vertical={false} />
            <XAxis
              dataKey="generacion"
              type="number"
              domain={[0, 'dataMax']}
              allowDecimals={false}
              tick={{ fontSize: 11, fill: TINTA_SECUNDARIA }}
              stroke={REJILLA}
              label={{ value: 'Generación', position: 'insideBottomRight', offset: -2, fontSize: 11, fill: TINTA_SECUNDARIA }}
            />
            <YAxis allowDecimals={false} width={44} tick={{ fontSize: 11, fill: TINTA_SECUNDARIA }} stroke={REJILLA} domain={[0, 'auto']} />
            <Tooltip
              cursor={{ stroke: TINTA_SECUNDARIA, strokeDasharray: '3 3' }}
              formatter={(v) => [`${numero(Number(v))} ${unidad}`, titulo]}
              labelFormatter={(g) => `Generación ${g}`}
              contentStyle={{ fontSize: 12, background: 'var(--popover)', borderColor: 'var(--border)', color: 'var(--popover-foreground)' }}
            />
            <Line type="stepAfter" dataKey={clave} stroke={SERIE} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}

export function GraficaConvergencia({ puntos, ultimo }: { puntos: readonly Progreso[]; ultimo: Progreso | null }) {
  const datos: Punto[] = puntos.map((p) => ({ generacion: p.generacion, duras: p.mejor.duras, blandas: p.mejor.blandas }))
  // La línea llega hasta la última generación aunque el mejor ya no haya cambiado.
  if (ultimo && (datos.length === 0 || ultimo.generacion > datos[datos.length - 1].generacion)) {
    datos.push({ generacion: ultimo.generacion, duras: ultimo.mejor.duras, blandas: ultimo.mejor.blandas })
  }
  if (datos.length === 0) return null
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Grafica datos={datos} clave="duras" titulo="Mejor: violaciones duras" unidad="h" />
      <Grafica datos={datos} clave="blandas" titulo="Mejor: penalización blanda" unidad="" />
    </div>
  )
}
