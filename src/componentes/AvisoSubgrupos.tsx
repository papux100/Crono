// Aviso "Recalcular subgrupos" (pantallas Salones y Grupos y asignaciones). Sale cuando un cambio de
// capacidad, de equipo o de alumnos hace que la regla automática (`subgruposNecesarios`) dé otro
// resultado para alguna asignación que al abrir el proyecto. El botón no ejecuta el algoritmo: aplica
// `recalcularSubgrupos` (actualiza las asignaciones y quita las clases no fijas afectadas). Nunca se
// recalcula en automático.

import { useMemo, useState } from 'react'
import { Split } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { nombreClase } from '@/lib/formato'
import { claveDiferencia, diferenciasNuevas, diferenciasSubgrupos, recalcularSubgrupos, type DiferenciaSubgrupos } from '@/lib/subgrupos'
import type { Clase, Proyecto } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const MAX_FILAS = 8

export interface ResumenRecalculo {
  cambiadas: number
  clasesQuitadas: number
  fijasAfectadas: string[]
}

/** Contenedor: lee el proyecto y la copia al abrir del store. */
export function AvisoSubgrupos() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const alAbrir = useInterfaz((e) => e.proyectoAlAbrir)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const [resumen, setResumen] = useState<ResumenRecalculo | null>(null)
  const diferencias = useMemo(() => diferenciasSubgrupos(proyecto), [proyecto])
  const nuevas = useMemo(() => new Set(diferenciasNuevas(proyecto, alAbrir).map(claveDiferencia)), [proyecto, alAbrir])

  const recalcular = () => {
    const r = recalcularSubgrupos(useProyecto.getState().proyecto)
    actualizar(() => r.proyecto)
    setResumen({ cambiadas: r.cambiadas.length, clasesQuitadas: r.clasesQuitadas, fijasAfectadas: r.fijasAfectadas.map((c) => nombreDeClase(proyecto, c)) })
  }
  return (
    <AvisoSubgruposVista
      proyecto={proyecto}
      diferencias={nuevas.size > 0 ? diferencias : []}
      nuevas={nuevas}
      resumen={resumen}
      deshabilitado={corriendo}
      onRecalcular={recalcular}
      onCerrar={() => setResumen(null)}
    />
  )
}

function nombreDeClase(proyecto: Proyecto, c: Clase): string {
  const materia = proyecto.materias.find((m) => m.id === c.materia)?.nombre ?? c.materia
  return nombreClase(c.grupo, materia, c.componente, c.subgrupo)
}

/** Vista del aviso (sin estado), para poder renderizarla en el humo con cualquier caso. */
export function AvisoSubgruposVista({
  proyecto,
  diferencias,
  nuevas,
  resumen,
  deshabilitado,
  onRecalcular,
  onCerrar,
}: {
  proyecto: Proyecto
  /** Lo que cambiaría al recalcular; vacío si no hay que avisar. */
  diferencias: readonly DiferenciaSubgrupos[]
  /** Claves (`claveDiferencia`) de las que no estaban al abrir. */
  nuevas: ReadonlySet<string>
  resumen: ResumenRecalculo | null
  deshabilitado?: boolean
  onRecalcular: () => void
  onCerrar: () => void
}) {
  const nombre = (d: DiferenciaSubgrupos) => nombreClase(d.grupo, proyecto.materias.find((m) => m.id === d.materia)?.nombre ?? d.materia, d.componente)
  return (
    <>
      {resumen && (
        <Alert>
          <Split />
          <AlertTitle>Subgrupos recalculados</AlertTitle>
          <AlertDescription>
            <p>
              Se {resumen.cambiadas === 1 ? 'actualizó 1 asignación' : `actualizaron ${resumen.cambiadas} asignaciones`} y se{' '}
              {resumen.clasesQuitadas === 1 ? 'quitó 1 clase' : `quitaron ${resumen.clasesQuitadas} clases`} del horario. Vuelve a ejecutar para programarlas.
            </p>
            {resumen.fijasAfectadas.length > 0 && (
              <p>
                No se tocaron estas clases fijas, que ya no coinciden con sus asignaciones: {resumen.fijasAfectadas.join('; ')}. Desfíjalas o quítalas para que el
                algoritmo las vuelva a programar.
              </p>
            )}
            <Button size="sm" variant="outline" className="mt-1" onClick={onCerrar}>
              Entendido
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {diferencias.length > 0 && (
        <Alert className="border-amber-500/50">
          <Split className="text-amber-600 dark:text-amber-400" />
          <AlertTitle>Los subgrupos ya no coinciden con la capacidad de los salones</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {diferencias.slice(0, MAX_FILAS).map((d) => (
                <li key={claveDiferencia(d)}>
                  {nombre(d)}: {d.nuevo === 2 ? 'el grupo completo ya no cabe; pasaría a subgrupos A y B' : 'ya cabe completo; dejaría de ir en subgrupos'}
                  {!nuevas.has(claveDiferencia(d)) && <span className="text-muted-foreground"> (ya estaba al abrir)</span>}
                </li>
              ))}
              {diferencias.length > MAX_FILAS && <li>y {diferencias.length - MAX_FILAS} más.</li>}
            </ul>
            <p>Recalcular actualiza esas asignaciones y quita del horario sus clases no fijas (no ejecuta el algoritmo). Las fijas no se tocan.</p>
            <Button size="sm" variant="outline" className="mt-1 text-foreground" disabled={deshabilitado} onClick={onRecalcular}>
              <Split /> Recalcular subgrupos
            </Button>
          </AlertDescription>
        </Alert>
      )}
    </>
  )
}
