import { useMemo } from 'react'
import { CalendarDays, CircleAlert, CircleCheck, CircleStop, ClipboardCheck, Play, TriangleAlert } from 'lucide-react'
import { revisarDisponibilidadGrupos, validarFactibilidad } from '@/algoritmo/factibilidad'
import type { MotivoParo } from '@/algoritmo/memetico'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Ayuda } from '@/componentes/Ayuda'
import { GraficaConvergencia } from '@/componentes/GraficaConvergencia'
import { cancelar, correr } from '@/lib/corrida'
import { numero } from '@/lib/formato'
import { cargarEjemplo } from '@/lib/archivo'
import { revisarAsignaciones } from '@/lib/asignaciones'
import { revisarIds } from '@/lib/ids'
import { requisitosParaCorrer } from '@/lib/proyecto'
import { ALGORITMO_POR_DEFECTO, type ParametrosAlgoritmo, type TipoAlgoritmo } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'
import { conNombresDeProfesor, nombreProfesor } from '@/lib/profesores'

const MOTIVO: Record<MotivoParo, string> = {
  generaciones: 'llegó al máximo de generaciones',
  sinMejora: 'pasó el límite de generaciones sin mejora',
  tiempo: 'llegó al límite de tiempo',
  evaluaciones: 'llegó al límite de evaluaciones',
  cancelado: 'se canceló (se conserva el mejor encontrado)',
}

export function Ejecutar() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const corrida = useInterfaz((e) => e.corrida)
  const irA = useInterfaz((e) => e.irA)
  // Con el proyecto actual: cada edición crea un proyecto nuevo y se vuelve a validar. Incluye las
  // ids repetidos y las asignaciones con un profesor que no puede impartir la materia (`Profesor.materias`).
  const hallazgos = useMemo(
    () => [...requisitosParaCorrer(proyecto), ...revisarIds(proyecto), ...revisarAsignaciones(proyecto), ...validarFactibilidad(proyecto)],
    [proyecto],
  )
  const grupos = useMemo(() => revisarDisponibilidadGrupos(proyecto), [proyecto])
  const errores = hallazgos.filter((h) => h.nivel === 'error')
  const ocupado = corrida.estado === 'corriendo' || corrida.estado === 'cancelando'
  const parametros: ParametrosAlgoritmo = { ...ALGORITMO_POR_DEFECTO, ...proyecto.configuracion.algoritmo }

  const cambiar = (cambio: Partial<ParametrosAlgoritmo>) =>
    actualizar((p) => ({ ...p, configuracion: { ...p.configuracion, algoritmo: { ...parametros, ...cambio } } }))
  const entero = (texto: string, minimo: number) => {
    const n = Math.round(Number(texto))
    return Number.isFinite(n) && n >= minimo ? n : null
  }

  const ultimo = corrida.ultimo
  const resultado = corrida.resultado

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Ejecutar</h1>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="size-4" /> Validación previa
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {hallazgos.length === 0 && (
              <p className="flex items-center gap-2 text-sm">
                <CircleCheck className="size-4 text-green-700 dark:text-green-400" /> Sin errores ni avisos: cada grupo cabe con margen en la disponibilidad de sus profesores.
              </p>
            )}
            <ul className="space-y-1.5 text-sm">
              {hallazgos.map((h, i) => (
                <li key={i} className="flex gap-2">
                  {h.nivel === 'error' ? (
                    <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                  ) : (
                    <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>
                    <span className="font-medium">{h.nivel === 'error' ? 'Error' : 'Aviso'}:</span> {conNombresDeProfesor(h.mensaje, proyecto.profesores)}
                  </span>
                </li>
              ))}
            </ul>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">
                Disponibilidad por grupo{' '}
                <Ayuda texto="Si un grupo no cabe aquí, habrá choques sin importar el algoritmo; que quepa no garantiza que no los haya." />
              </summary>
              <Table className="mt-2">
                <TableHeader>
                  <TableRow>
                    <TableHead>Grupo</TableHead>
                    <TableHead className="text-right">Horas de clase</TableHead>
                    <TableHead>Caso más justo</TableHead>
                    <TableHead className="text-right">Horas / casillas</TableHead>
                    <TableHead className="text-right">Margen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grupos.map((g) => (
                    <TableRow key={g.grupo}>
                      <TableCell>
                        {g.grupo}{' '}
                        {g.nivel !== 'ok' && <Badge variant={g.nivel === 'error' ? 'destructive' : 'secondary'}>{g.nivel}</Badge>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{g.horasGrupo}</TableCell>
                      <TableCell className="max-w-48 truncate" title={g.profesores.map((id) => nombreProfesor(proyecto.profesores, id)).join(', ')}>
                        {g.profesores.map((id) => nombreProfesor(proyecto.profesores, id)).join(', ')}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {g.horas} / {g.casillas}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{Number.isFinite(g.margen) ? `${Math.round(g.margen * 100)}%` : '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </details>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              Parámetros <Ayuda texto="Se guardan en el proyecto." />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Tipo</Label>
                <Select value={parametros.tipo} disabled={ocupado} onValueChange={(v) => cambiar({ tipo: v as TipoAlgoritmo })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="memetico">Memético (AG + búsqueda local)</SelectItem>
                    <SelectItem value="genetico">Genético puro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="poblacion">Población</Label>
                <Input
                  id="poblacion"
                  type="number"
                  min={2}
                  disabled={ocupado}
                  defaultValue={parametros.poblacion}
                  key={`p${parametros.poblacion}`}
                  onBlur={(e) => {
                    const n = entero(e.target.value, 2)
                    if (n !== null) cambiar({ poblacion: n })
                    else e.target.value = String(parametros.poblacion)
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="generaciones">Generaciones</Label>
                <Input
                  id="generaciones"
                  type="number"
                  min={1}
                  disabled={ocupado}
                  defaultValue={parametros.generaciones}
                  key={`g${parametros.generaciones}`}
                  onBlur={(e) => {
                    const n = entero(e.target.value, 1)
                    if (n !== null) cambiar({ generaciones: n })
                    else e.target.value = String(parametros.generaciones)
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="semilla">Semilla</Label>
                <Input
                  id="semilla"
                  type="number"
                  placeholder="aleatoria"
                  disabled={ocupado}
                  defaultValue={parametros.semilla ?? ''}
                  key={`s${parametros.semilla}`}
                  onBlur={(e) => {
                    const texto = e.target.value.trim()
                    const n = entero(texto, 0)
                    if (texto === '') cambiar({ semilla: null })
                    else if (n !== null) cambiar({ semilla: n })
                    else e.target.value = String(parametros.semilla ?? '')
                  }}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Cruza {parametros.cruza} · mutación {parametros.mutacion} ·{' '}
              {parametros.tipo === 'memetico' ? `búsqueda local en ${parametros.busquedaLocal * 100}% de los hijos (${parametros.pasosBusquedaLocal} pasos)` : 'sin búsqueda local'} · paro tras{' '}
              {parametros.paroSinMejora} generaciones sin mejora · {parametros.respetarFijas ? 'respeta' : 'no respeta'} las clases fijas.
            </p>
            <div className="flex items-center gap-2">
              <Button onClick={correr} disabled={ocupado || errores.length > 0}>
                <Play /> Correr
              </Button>
              {ocupado && (
                <Button variant="outline" onClick={cancelar} disabled={corrida.estado === 'cancelando'}>
                  <CircleStop /> {corrida.estado === 'cancelando' ? 'Cancelando…' : 'Cancelar'}
                </Button>
              )}
              {errores.length > 0 && !ocupado && (
                <span className="text-sm text-muted-foreground">
                  Corrige los errores de la validación para correr.{' '}
                  <button type="button" className="underline" onClick={() => cargarEjemplo('sintetico')}>
                    Cargar el ejemplo sintético
                  </button>
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {(ultimo || corrida.estado === 'corriendo') && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-3">
              Progreso
              {ultimo && (
                <span className="text-sm font-normal text-muted-foreground">
                  generación {ultimo.generacion} de {resultado?.parametros.generaciones ?? parametros.generaciones} · mejor {ultimo.mejor.duras} duras y{' '}
                  {numero(ultimo.mejor.blandas)} blandas · promedio {numero(ultimo.promedio.duras, 1)} y {numero(ultimo.promedio.blandas)} ·{' '}
                  {numero(ultimo.evaluaciones)} evaluaciones · {numero(ultimo.ms / 1000, 1)} s
                </span>
              )}
              {corrida.estado === 'corriendo' && !ultimo && <span className="text-sm font-normal text-muted-foreground">Creando la población inicial…</span>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <GraficaConvergencia puntos={corrida.puntos} ultimo={ultimo} />
          </CardContent>
        </Card>
      )}

      {corrida.estado === 'error' && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>La corrida falló</AlertTitle>
          <AlertDescription>{corrida.mensaje}</AlertDescription>
        </Alert>
      )}

      {corrida.estado === 'terminada' && resultado && (
        <Alert>
          <CircleCheck />
          <AlertTitle>
            Terminó: {resultado.aptitud.duras} h de violaciones duras y {numero(resultado.aptitud.blandas)} de penalización blanda
          </AlertTitle>
          <AlertDescription>
            <p>
              {resultado.parametros.tipo === 'memetico' ? 'Memético' : 'Genético'}, semilla {resultado.semilla}: {resultado.generaciones} generaciones,{' '}
              {numero(resultado.evaluaciones)} evaluaciones, {numero(resultado.ms / 1000, 1)} s; {MOTIVO[resultado.motivo]}.
            </p>
            {corrida.mensaje ? (
              <p className="text-destructive">{corrida.mensaje}</p>
            ) : (
              <p>El horario ya está en el proyecto.</p>
            )}
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => irA('horarios')}>
                <CalendarDays /> Ver horarios
              </Button>
              <Button size="sm" variant="outline" onClick={() => irA('evaluacion')}>
                <ClipboardCheck /> Ver evaluación
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
