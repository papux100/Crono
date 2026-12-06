import { useMemo, useState } from 'react'
import { Info } from 'lucide-react'
import { NOMBRES_REGLAS, REGLAS, REGLAS_BLANDAS, REGLAS_DURAS, esDura, type Regla } from '@/algoritmo/reglas'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Ayuda } from '@/componentes/Ayuda'
import { useEvaluacion } from '@/lib/evaluacion'
import { numero } from '@/lib/formato'
import { PESOS_POR_DEFECTO } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'
import { conNombresDeProfesor } from '@/lib/profesores'

const TODOS = '*'

export function Evaluacion() {
  const proyecto = useProyecto((e) => e.proyecto)
  const { resultado, excluidas, nota } = useEvaluacion()
  const verVista = useInterfaz((e) => e.verVista)
  const seleccionarClase = useInterfaz((e) => e.seleccionarClase)
  const irA = useInterfaz((e) => e.irA)
  const [grupo, setGrupo] = useState(TODOS)
  const [regla, setRegla] = useState(TODOS)

  const pesos = { ...PESOS_POR_DEFECTO, ...proyecto.configuracion.pesos } as unknown as Record<string, number>
  const cuenta = (r: Regla) => !excluidas.includes(r)
  const blandas = [...REGLAS_BLANDAS].filter(cuenta).sort((a, b) => resultado.desglose[b].penalizacion - resultado.desglose[a].penalizacion)

  const violaciones = useMemo(
    () => resultado.violaciones.filter((v) => (grupo === TODOS || v.grupo === grupo) && (regla === TODOS || v.regla === regla)),
    [resultado, grupo, regla],
  )
  const porRegla = REGLAS.map((r) => ({ regla: r, lista: violaciones.filter((v) => v.regla === r) })).filter((x) => x.lista.length > 0)

  const abrir = (grupoId: string | undefined, claseId: string | undefined) => {
    if (!grupoId) return
    verVista('grupo', grupoId)
    seleccionarClase(claseId ?? null)
    irA('horarios')
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Evaluación</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="gap-1 py-3">
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-normal text-muted-foreground">Violaciones duras</CardTitle>
          </CardHeader>
          <CardContent className={`px-4 text-2xl font-semibold ${resultado.duras > 0 ? 'text-destructive' : ''}`}>{resultado.duras} h</CardContent>
        </Card>
        <Card className="gap-1 py-3">
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-normal text-muted-foreground">Penalización blanda</CardTitle>
          </CardHeader>
          <CardContent className="px-4 text-2xl font-semibold">{numero(resultado.blandas)}</CardContent>
        </Card>
        <Card className="gap-1 py-3">
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-normal text-muted-foreground">Clases</CardTitle>
          </CardHeader>
          <CardContent className="px-4 text-2xl font-semibold">{proyecto.horario.length}</CardContent>
        </Card>
        <Card className="gap-1 py-3">
          <CardHeader className="px-4">
            <CardTitle className="text-sm font-normal text-muted-foreground">Reglas excluidas</CardTitle>
          </CardHeader>
          <CardContent className="px-4 text-2xl font-semibold">{excluidas.length}</CardContent>
        </Card>
      </div>

      {nota && (
        <Alert>
          <Info />
          <AlertTitle>Horario publicado: {excluidas.length} reglas excluidas de los totales</AlertTitle>
          <AlertDescription>
            <p>{nota}</p>
            <p>Excluidas: {excluidas.map((r) => NOMBRES_REGLAS[r]).join(', ')}.</p>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div>
          <h2 className="mb-1 font-medium">Reglas duras (horas en violación)</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Regla</TableHead>
                <TableHead className="text-right">Horas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {REGLAS_DURAS.filter(cuenta).map((r) => (
                <TableRow key={r} className={resultado.desglose[r].cantidad ? '' : 'text-muted-foreground'}>
                  <TableCell>{NOMBRES_REGLAS[r]}</TableCell>
                  <TableCell className="text-right tabular-nums">{resultado.desglose[r].cantidad}</TableCell>
                </TableRow>
              ))}
              <TableRow className="font-medium">
                <TableCell>Total</TableCell>
                <TableCell className="text-right tabular-nums">{resultado.duras}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
        <div>
          <h2 className="mb-1 font-medium">Reglas blandas</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Regla</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">Peso</TableHead>
                <TableHead className="text-right">Penalización</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {blandas.map((r) => (
                <TableRow key={r} className={resultado.desglose[r].penalizacion ? '' : 'text-muted-foreground'}>
                  <TableCell>{NOMBRES_REGLAS[r]}</TableCell>
                  <TableCell className="text-right tabular-nums">{resultado.desglose[r].cantidad}</TableCell>
                  <TableCell className="text-right tabular-nums">{pesos[r] ?? 0}</TableCell>
                  <TableCell className="text-right tabular-nums">{numero(resultado.desglose[r].penalizacion)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="font-medium">
                <TableCell colSpan={3}>Total</TableCell>
                <TableCell className="text-right tabular-nums">{numero(resultado.blandas)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      {excluidas.length > 0 && (
        <div>
          <h2 className="mb-1 font-medium">Excluidas (no suman a los totales)</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Regla</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {excluidas.map((r) => (
                <TableRow key={r} className="text-muted-foreground">
                  <TableCell>{NOMBRES_REGLAS[r]}</TableCell>
                  <TableCell>{esDura(r) ? 'dura' : 'blanda'}</TableCell>
                  <TableCell className="text-right tabular-nums">{resultado.desglose[r].cantidad}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 font-medium">Violaciones</h2>
          <Select value={regla} onValueChange={setRegla}>
            <SelectTrigger className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todas las reglas</SelectItem>
              {REGLAS.filter((r) => resultado.desglose[r].cantidad > 0).map((r) => (
                <SelectItem key={r} value={r}>
                  {NOMBRES_REGLAS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={grupo} onValueChange={setGrupo}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos los grupos</SelectItem>
              {proyecto.grupos.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {violaciones.length} casos <Ayuda texto="Haz clic en un caso para verlo en Horarios." />
          </span>
        </div>
        {porRegla.length === 0 && <p className="text-sm text-muted-foreground">Sin violaciones con estos filtros.</p>}
        {porRegla.map(({ regla: r, lista }) => {
          const fuera = excluidas.includes(r)
          return (
            <div key={r} className={fuera ? 'opacity-60' : ''}>
              <h3 className="mt-3 mb-1 flex items-center gap-2 text-sm font-medium">
                {NOMBRES_REGLAS[r]}
                <Badge variant={esDura(r) && !fuera ? 'destructive' : 'secondary'}>{esDura(r) ? 'dura' : 'blanda'}</Badge>
                <span className="font-normal text-muted-foreground">
                  {lista.length} casos{fuera ? ' · excluida' : ''}
                </span>
              </h3>
              <ul className="divide-y rounded-md border text-sm">
                {lista.map((v, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      disabled={!v.grupo}
                      onClick={() => abrir(v.grupo, v.clases[0])}
                      className="flex w-full gap-3 px-3 py-1.5 text-left hover:bg-accent disabled:cursor-default disabled:hover:bg-transparent"
                    >
                      <span className="w-14 shrink-0 text-right tabular-nums text-muted-foreground">
                        {v.tipo === 'dura' ? `${v.cantidad} h` : `+${numero(v.penalizacion)}`}
                      </span>
                      <span>{conNombresDeProfesor(v.mensaje, proyecto.profesores)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}
