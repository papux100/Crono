// Pantalla Grupos y asignaciones (docs/contexto.md, sección 6): eliges un grupo y ves sus
// asignaciones (materia, componente, horas y profesor). El profesor se elige de una lista con los que
// pueden impartir la materia (`Profesor.materias`). Al cambiarlo, cambia también en las clases del
// horario actual (`cambiarProfesorAsignacion`). No mueve clases: si el cambio deja choques de
// profesor, avisa y ofrece ir a Ejecutar.

import { useMemo } from 'react'
import { CircleAlert, Play, TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  cambiarProfesorAsignacion,
  filasDelGrupo,
  profesoresPara,
  puedeImpartir,
  revisarAsignaciones,
  soloFijas,
  violacionesProfesorDeClases,
  type ClaveAsignacion,
} from '@/lib/asignaciones'
import { useEvaluacion } from '@/lib/evaluacion'
import { LETRA_COMPONENTE } from '@/lib/formato'
import { cn } from '@/lib/utils'
import type { Proyecto } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

/** Valor del select para "Sin profesor" (Radix no acepta un valor vacío). */
const SIN_PROFESOR = '__sin-profesor__'
const MAX_MENSAJES = 5

export function Grupos() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const id = useInterfaz((e) => e.grupoEditado)
  const verGrupo = useInterfaz((e) => e.verGrupo)
  const irA = useInterfaz((e) => e.irA)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  // Evaluación del proyecto actual (se recalcula con cada cambio, no es la de la última corrida).
  const evaluacion = useEvaluacion()

  const grupo = proyecto.grupos.find((g) => g.id === id) ?? proyecto.grupos[0] ?? null
  const errores = useMemo(() => revisarAsignaciones(proyecto), [proyecto])
  const filas = useMemo(() => (grupo ? filasDelGrupo(proyecto, grupo.id) : []), [proyecto, grupo])
  const violaciones = useMemo(() => {
    if (!grupo) return []
    const clases = new Set(proyecto.horario.filter((c) => c.grupo === grupo.id).map((c) => c.id))
    return violacionesProfesorDeClases(evaluacion.resultado, clases, evaluacion.excluidas)
  }, [proyecto.horario, grupo, evaluacion])

  if (!grupo) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Grupos y asignaciones</h1>
        <p className="text-sm text-muted-foreground">Este proyecto no tiene grupos.</p>
      </div>
    )
  }

  const hayProfesores = proyecto.profesores.length > 0
  const errorDe = (clave: ClaveAsignacion) =>
    errores.find((e) => e.grupo === clave.grupo && e.materia === clave.materia && e.componente === clave.componente)
  const cambiar = (clave: ClaveAsignacion, valor: string) =>
    actualizar((p) => cambiarProfesorAsignacion(p, clave, valor === SIN_PROFESOR ? null : valor))

  return (
    <div className="grid grid-cols-[13rem_minmax(0,1fr)] gap-4">
      <ListaGrupos proyecto={proyecto} errores={errores} seleccionado={grupo.id} hayProfesores={hayProfesores} onSeleccionar={verGrupo} />

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold">Grupo {grupo.id}</h1>
          <span className="text-sm text-muted-foreground">
            {grupo.semestre}.º semestre · {grupo.alumnos} alumnos · {grupo.turno} · {filas.length} componentes
          </span>
        </div>

        {corriendo && (
          <Alert>
            <TriangleAlert />
            <AlertTitle>El algoritmo está corriendo; la edición se reactiva al terminar.</AlertTitle>
          </Alert>
        )}
        {!hayProfesores && (
          <p className="text-sm text-muted-foreground">
            Este proyecto no tiene profesores (por ejemplo, el horario publicado): las asignaciones quedan sin profesor.
          </p>
        )}

        {violaciones.length > 0 && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>El horario actual queda con choques de profesor en este grupo</AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-4">
                {violaciones.slice(0, MAX_MENSAJES).map((v, i) => (
                  <li key={i}>{v.mensaje}</li>
                ))}
                {violaciones.length > MAX_MENSAJES && <li>y {violaciones.length - MAX_MENSAJES} más.</li>}
              </ul>
              {soloFijas(violaciones, proyecto.horario) ? (
                <p>Estas clases son fijas; volver a ejecutar no lo resuelve.</p>
              ) : (
                <p>Las clases no se mueven solas: vuelve a generar el horario para acomodarlas.</p>
              )}
              <Button size="sm" variant="outline" className="mt-1 text-foreground" onClick={() => irA('ejecutar')}>
                <Play /> Ir a Ejecutar
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Materia</TableHead>
              <TableHead>Componente</TableHead>
              <TableHead className="text-right">Horas</TableHead>
              <TableHead className="w-72">Profesor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.map(({ asignacion: a, materia, horas }) => {
              const clave: ClaveAsignacion = { grupo: a.grupo, materia: a.materia, componente: a.componente }
              const error = errorDe(clave)
              const sinProfesor = hayProfesores && a.profesor === null
              const opciones = profesoresPara(proyecto, a.materia)
              const actual = a.profesor ? proyecto.profesores.find((p) => p.id === a.profesor) : undefined
              const actualNoPermitido = actual && !puedeImpartir(actual, a.materia)
              return (
                <TableRow
                  key={`${a.materia}|${a.componente}`}
                  className={cn(error && 'bg-destructive/10 hover:bg-destructive/15', sinProfesor && 'bg-amber-500/10 hover:bg-amber-500/15')}
                >
                  <TableCell>
                    <div className="font-medium">{materia?.nombre ?? a.materia}</div>
                    {error && <div className="text-xs text-destructive">{error.profesor} no puede impartir esta materia.</div>}
                    {sinProfesor && <div className="text-xs text-amber-700">Sin profesor.</div>}
                  </TableCell>
                  <TableCell>
                    {LETRA_COMPONENTE[a.componente]}
                    {a.subgrupos === 2 && <span className="text-muted-foreground"> · A y B</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {horas} h{a.subgrupos === 2 && <span className="text-muted-foreground"> × 2</span>}
                  </TableCell>
                  <TableCell>
                    <Select value={a.profesor ?? SIN_PROFESOR} onValueChange={(v) => cambiar(clave, v)} disabled={corriendo}>
                      <SelectTrigger className={cn('w-full', error && 'border-destructive')} aria-invalid={!!error}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SIN_PROFESOR}>Sin profesor</SelectItem>
                        {actualNoPermitido && (
                          <SelectItem value={actual.id}>
                            {actual.id} (no puede impartir)
                          </SelectItem>
                        )}
                        {opciones.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        <p className="text-xs text-muted-foreground">
          La lista de cada materia solo muestra a los profesores que pueden impartirla (se marca en la pantalla Profesores). Al cambiar el profesor,
          también cambia en las clases del horario actual, sin moverlas.
        </p>
      </div>
    </div>
  )
}

function ListaGrupos({
  proyecto,
  errores,
  seleccionado,
  hayProfesores,
  onSeleccionar,
}: {
  proyecto: Proyecto
  errores: readonly { grupo: string }[]
  seleccionado: string
  hayProfesores: boolean
  onSeleccionar: (id: string) => void
}) {
  return (
    <nav className="space-y-0.5" aria-label="Grupos">
      <div className="px-2 pb-1 text-xs text-muted-foreground">Grupo</div>
      {proyecto.grupos.map((g) => {
        const conError = errores.filter((e) => e.grupo === g.id).length
        const sinProfesor = hayProfesores ? proyecto.asignaciones.filter((a) => a.grupo === g.id && a.profesor === null).length : 0
        return (
          <button
            key={g.id}
            type="button"
            onClick={() => onSeleccionar(g.id)}
            title={
              [conError && `${conError} con profesor que no puede impartir la materia`, sinProfesor && `${sinProfesor} sin profesor`].filter(Boolean).join('; ') ||
              undefined
            }
            className={cn(
              'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
              g.id === seleccionado ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
            )}
          >
            <span className="font-medium">{g.id}</span>
            {conError > 0 ? (
              <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Profesor que no puede impartir" />
            ) : (
              sinProfesor > 0 && <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-label="Sin profesor" />
            )}
            <span className={cn('ml-auto text-xs', g.id !== seleccionado && 'text-muted-foreground')}>
              {g.semestre}.º · {g.alumnos} · {g.turno}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
