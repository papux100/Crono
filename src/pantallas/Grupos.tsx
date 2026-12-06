// Pantalla Grupos y asignaciones (docs/contexto.md, sección 6): eliges un grupo y ves sus
// asignaciones (materia, componente, horas y profesor). El profesor se elige de una lista con los que
// pueden impartir la materia (`Profesor.materias`). Al cambiarlo, cambia también en las clases del
// horario actual (`cambiarProfesorAsignacion`). No mueve clases: si el cambio deja choques de
// profesor, avisa y ofrece ir a Ejecutar.
//
// También crea grupos (clave 9 + semestre + turno, con sufijo -2, -3… si ya existe), edita los alumnos
// (el turno sale de la clave y no se edita) y quita grupos con confirmación (`src/lib/grupos.ts`). El
// formulario de grupo nuevo y la confirmación de quitar van en el panel derecho (`PanelGrupos`).
//
// Cada grupo tiene su propia lista de materias (`grupo.materias`): se quitan con "Quitar del grupo"
// (borra sus asignaciones y clases, fijas incluidas, con confirmación) y se agregan con "Agregar
// materia al grupo" (sin profesor, subgrupos por capacidad). La tabla marca las optativas y las de otro
// semestre, y avisa, solo como información, qué obligatorias de su semestre no lleva.

import { useMemo, useState } from 'react'
import { BookMinus, BookPlus, CircleAlert, Info, Play, TriangleAlert, UserRoundMinus, UsersRound } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AvisoSubgrupos } from '@/componentes/AvisoSubgrupos'
import { Ayuda } from '@/componentes/Ayuda'
import { Confirmacion } from '@/componentes/Confirmacion'
import { ListaConBusqueda } from '@/componentes/ListaConBusqueda'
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
import {
  agregarMateriasAlGrupo,
  cambiarAlumnos,
  crearGrupo,
  etiquetasMateria,
  materiasFaltantes,
  materiasParaAgregar,
  quitarGrupo,
  quitarMateriaDelGrupo,
  resumenQuitarGrupo,
  resumenQuitarMateriaDelGrupo,
  semestresDisponibles,
  siguienteClave,
  validarAlumnos,
  type ResumenQuitarGrupo,
  type ResumenQuitarMateria,
  type TurnoGrupo,
} from '@/lib/grupos'
import { conNombresDeProfesor, nombreProfesor, vecinoAlQuitar } from '@/lib/profesores'
import { LETRA_COMPONENTE } from '@/lib/formato'
import { cn } from '@/lib/utils'
import { materiasDelSemestre, type Grupo, type IdMateria, type Proyecto } from '@/modelo'
import { PANEL_GRUPOS_INICIAL, useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

/** Valor del select para "Sin profesor" (Radix no acepta un valor vacío). */
const SIN_PROFESOR = '__sin-profesor__'
const MAX_MENSAJES = 5

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

const abrirPanel = (cambio: Partial<typeof PANEL_GRUPOS_INICIAL>) => useInterfaz.getState().setPanelGrupos({ ...PANEL_GRUPOS_INICIAL, ...cambio })

/** Selecciona un grupo; lo abierto en el panel para otro grupo (quitarlo, agregarle o quitarle materias) se cierra. */
function seleccionarGrupo(id: string | null) {
  const ui = useInterfaz.getState()
  ui.verGrupo(id)
  const { quitando, agregandoMateria, quitandoMateria } = ui.panelGrupos
  if (quitando || agregandoMateria || quitandoMateria) ui.setPanelGrupos({ ...ui.panelGrupos, quitando: null, agregandoMateria: null, quitandoMateria: null })
}

/** Quita la materia del grupo (asignaciones y clases, fijas incluidas) y cierra el panel. */
export function quitarMateriaDesdePanel(grupo: string, materia: IdMateria) {
  useProyecto.getState().actualizar((p) => quitarMateriaDelGrupo(p, grupo, materia))
  abrirPanel({})
  const ui = useInterfaz.getState()
  if (ui.claseSeleccionada && !useProyecto.getState().proyecto.horario.some((c) => c.id === ui.claseSeleccionada)) ui.seleccionarClase(null)
}

/** Agrega las materias al grupo (sin profesor) y cierra el panel. */
export function agregarMateriasDesdePanel(grupo: string, materias: readonly IdMateria[]) {
  useProyecto.getState().actualizar((p) => agregarMateriasAlGrupo(p, grupo, materias))
  abrirPanel({})
}

/** Crea el grupo, lo deja seleccionado y cierra el panel. */
export function crearGrupoDesdePanel(datos: { semestre: number; turno: TurnoGrupo; alumnos: number; materias?: readonly IdMateria[] }) {
  let nuevo: string | null = null
  useProyecto.getState().actualizar((p) => {
    const r = crearGrupo(p, datos)
    nuevo = r.id
    return r.proyecto
  })
  seleccionarGrupo(nuevo)
  abrirPanel({})
}

/** Quita el grupo; queda seleccionado el siguiente y, si Horarios lo mostraba, el primero. */
export function quitarGrupoDesdePanel(quitado: string) {
  const ui = useInterfaz.getState()
  const vecino = vecinoAlQuitar(
    useProyecto.getState().proyecto.grupos.map((g) => g.id),
    quitado,
  )
  useProyecto.getState().actualizar((p) => quitarGrupo(p, quitado))
  seleccionarGrupo(vecino)
  abrirPanel({})
  if (ui.vista.tipo === 'grupo' && ui.vista.id === quitado) ui.verVista('grupo', useProyecto.getState().proyecto.grupos[0]?.id ?? null)
  if (ui.claseSeleccionada && !useProyecto.getState().proyecto.horario.some((c) => c.id === ui.claseSeleccionada)) ui.seleccionarClase(null)
}

export function Grupos() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const id = useInterfaz((e) => e.grupoEditado)
  const irA = useInterfaz((e) => e.irA)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  // Evaluación del proyecto actual (se recalcula con cada cambio, no es la de la última corrida).
  const evaluacion = useEvaluacion()

  const grupo = proyecto.grupos.find((g) => g.id === id) ?? proyecto.grupos[0] ?? null
  const errores = useMemo(() => revisarAsignaciones(proyecto), [proyecto])
  const filas = useMemo(() => (grupo ? filasDelGrupo(proyecto, grupo.id) : []), [proyecto, grupo])
  const faltantes = useMemo(() => (grupo ? materiasFaltantes(proyecto, grupo) : []), [proyecto, grupo])
  const hayParaAgregar = useMemo(() => (grupo ? materiasParaAgregar(proyecto, grupo).length > 0 : false), [proyecto, grupo])
  const violaciones = useMemo(() => {
    if (!grupo) return []
    const clases = new Set(proyecto.horario.filter((c) => c.grupo === grupo.id).map((c) => c.id))
    return violacionesProfesorDeClases(evaluacion.resultado, clases, evaluacion.excluidas)
  }, [proyecto.horario, grupo, evaluacion])

  const botonNuevo = (
    <Button size="sm" variant="outline" disabled={corriendo} onClick={() => abrirPanel({ creando: true })}>
      <UsersRound /> Nuevo grupo
    </Button>
  )

  if (!grupo) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Grupos y asignaciones</h1>
        <p className="text-sm text-muted-foreground">
          {proyecto.materias.length === 0
            ? 'Este proyecto no tiene grupos ni materias. Para crear un grupo, primero agrega las materias de su semestre en Mapa curricular.'
            : 'Este proyecto no tiene grupos. Crea uno con Nuevo grupo.'}
        </p>
        {botonNuevo}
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
      <ListaGrupos
        proyecto={proyecto}
        errores={errores}
        seleccionado={grupo.id}
        hayProfesores={hayProfesores}
        onSeleccionar={seleccionarGrupo}
        acciones={
          <>
            {botonNuevo}
            <Button size="sm" variant="outline" disabled={corriendo} onClick={() => abrirPanel({ quitando: grupo.id })}>
              <UserRoundMinus /> Quitar grupo
            </Button>
          </>
        }
      />

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold">Grupo {grupo.id}</h1>
          <span className="text-sm text-muted-foreground">
            {grupo.semestre}.º semestre · turno {grupo.turno} (sale de la clave) · {filas.length} componentes
          </span>
          <CampoAlumnos key={grupo.id} grupo={grupo} deshabilitado={corriendo} onCambiar={(n) => actualizar((p) => cambiarAlumnos(p, grupo.id, n))} />
        </div>

        {corriendo && (
          <Alert>
            <TriangleAlert />
            <AlertTitle>El algoritmo está corriendo; la edición se reactiva al terminar.</AlertTitle>
          </Alert>
        )}
        <AvisoSubgrupos />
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
                  <li key={i}>{conNombresDeProfesor(v.mensaje, proyecto.profesores)}</li>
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

        {faltantes.length > 0 && (
          <Alert>
            <Info />
            <AlertTitle>No lleva: {faltantes.map((m) => m.nombre).join(', ')}</AlertTitle>
            <AlertDescription>
              {faltantes.length === 1 ? 'Es obligatoria' : 'Son obligatorias'} de su {grupo.semestre}.º semestre. Si el grupo {faltantes.length === 1 ? 'la' : 'las'} cursa,
              agrégala{faltantes.length === 1 ? '' : 's'} con Agregar materia al grupo.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={corriendo || !hayParaAgregar}
            title={hayParaAgregar ? undefined : 'El grupo ya lleva todas las materias del catálogo.'}
            onClick={() => abrirPanel({ agregandoMateria: grupo.id })}
          >
            <BookPlus /> Agregar materia al grupo
          </Button>
          <span className="text-xs text-muted-foreground">{plural(grupo.materias.length, 'materia', 'materias')}</span>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Materia</TableHead>
              <TableHead>Componente</TableHead>
              <TableHead className="text-right">Horas</TableHead>
              <TableHead className="w-72">
                <span className="flex items-center gap-1.5">
                  Profesor
                  <Ayuda texto="La lista de cada materia solo muestra a los profesores que pueden impartirla (se marca en la pantalla Profesores). Al cambiar el profesor, también cambia en las clases del horario actual, sin moverlas." />
                </span>
              </TableHead>
              <TableHead className="w-0" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.map(({ asignacion: a, materia, horas }, i) => {
              // La primera fila de cada materia lleva sus marcas y el botón para quitarla del grupo.
              const primera = i === 0 || filas[i - 1].asignacion.materia !== a.materia
              const filasMateria = primera ? filas.filter((f) => f.asignacion.materia === a.materia).length : 0
              const etiquetas = primera && materia ? etiquetasMateria(materia, grupo) : []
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
                    <div className="font-medium">
                      {materia?.nombre ?? a.materia}
                      {etiquetas.map((t) => (
                        <span key={t} className="ml-1.5 rounded border px-1 py-px text-xs font-normal text-muted-foreground">
                          {t}
                        </span>
                      ))}
                    </div>
                    {error && <div className="text-xs text-destructive">{nombreProfesor(proyecto.profesores, error.profesor ?? null)} no puede impartir esta materia.</div>}
                    {sinProfesor && <div className="text-xs text-amber-700 dark:text-amber-400">Sin profesor.</div>}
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
                            {nombreProfesor(proyecto.profesores, actual.id)} (no puede impartir)
                          </SelectItem>
                        )}
                        {opciones.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {nombreProfesor(proyecto.profesores, p.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  {primera && (
                    <TableCell rowSpan={filasMateria} className="align-top">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-muted-foreground"
                        disabled={corriendo}
                        aria-label={`Quitar ${materia?.nombre ?? a.materia} del grupo`}
                        onClick={() => abrirPanel({ quitandoMateria: { grupo: grupo.id, materia: a.materia } })}
                      >
                        <BookMinus /> Quitar del grupo
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

/** Contenido del panel derecho en Grupos y asignaciones: el formulario de grupo nuevo o la confirmación de quitar uno. */
export function PanelGrupos() {
  const panel = useInterfaz((e) => e.panelGrupos)
  const proyecto = useProyecto((e) => e.proyecto)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const quitando = panel.quitando && proyecto.grupos.some((g) => g.id === panel.quitando) ? panel.quitando : null
  const agregandoA = panel.agregandoMateria ? (proyecto.grupos.find((g) => g.id === panel.agregandoMateria) ?? null) : null
  // La materia sigue en el grupo (en su lista o en alguna asignación); si no, la confirmación ya no aplica.
  const pendiente = panel.quitandoMateria
  const quitandoMateria =
    pendiente &&
    (proyecto.grupos.some((g) => g.id === pendiente.grupo && g.materias.includes(pendiente.materia)) ||
      proyecto.asignaciones.some((a) => a.grupo === pendiente.grupo && a.materia === pendiente.materia))
      ? pendiente
      : null
  if (!panel.creando && !quitando && !agregandoA && !quitandoMateria) {
    return <p className="pt-2 text-sm text-muted-foreground">Usa Nuevo grupo, Quitar grupo, Agregar materia al grupo o Quitar del grupo; el formulario aparece aquí.</p>
  }
  return (
    <div className="space-y-3 pt-2">
      {corriendo && <p className="text-sm text-muted-foreground">El algoritmo está corriendo; la edición se reactiva al terminar.</p>}
      {panel.creando && (
        <fieldset disabled={corriendo} className="min-w-0">
          <FormularioGrupo proyecto={proyecto} deshabilitado={corriendo} onCrear={crearGrupoDesdePanel} onCancelar={() => abrirPanel({})} />
        </fieldset>
      )}
      {quitando && (
        <ConfirmarQuitarGrupo
          id={quitando}
          resumen={resumenQuitarGrupo(proyecto, quitando)}
          deshabilitado={corriendo}
          onConfirmar={() => quitarGrupoDesdePanel(quitando)}
          onCancelar={() => abrirPanel({})}
        />
      )}
      {agregandoA && (
        <fieldset disabled={corriendo} className="min-w-0">
          <FormularioAgregarMaterias
            key={agregandoA.id}
            proyecto={proyecto}
            grupo={agregandoA}
            onAgregar={(ids) => agregarMateriasDesdePanel(agregandoA.id, ids)}
            onCancelar={() => abrirPanel({})}
          />
        </fieldset>
      )}
      {quitandoMateria && (
        <ConfirmarQuitarMateria
          grupo={quitandoMateria.grupo}
          nombre={proyecto.materias.find((m) => m.id === quitandoMateria.materia)?.nombre ?? quitandoMateria.materia}
          resumen={resumenQuitarMateriaDelGrupo(proyecto, quitandoMateria.grupo, quitandoMateria.materia)}
          deshabilitado={corriendo}
          onConfirmar={() => quitarMateriaDesdePanel(quitandoMateria.grupo, quitandoMateria.materia)}
          onCancelar={() => abrirPanel({})}
        />
      )}
    </div>
  )
}

function ListaGrupos({
  proyecto,
  errores,
  seleccionado,
  hayProfesores,
  onSeleccionar,
  acciones,
}: {
  proyecto: Proyecto
  errores: readonly { grupo: string }[]
  seleccionado: string
  hayProfesores: boolean
  onSeleccionar: (id: string) => void
  acciones: React.ReactNode
}) {
  const conError = (id: string) => errores.filter((e) => e.grupo === id).length
  const sinProfesor = (id: string) => (hayProfesores ? proyecto.asignaciones.filter((a) => a.grupo === id && a.profesor === null).length : 0)
  return (
    <ListaConBusqueda
      etiqueta="Grupos"
      items={proyecto.grupos}
      seleccionado={seleccionado}
      onSeleccionar={onSeleccionar}
      acciones={acciones}
      encabezado={<span>Grupo</span>}
      titulo={(g) =>
        [conError(g.id) && `${conError(g.id)} con profesor que no puede impartir la materia`, sinProfesor(g.id) && `${sinProfesor(g.id)} sin profesor`]
          .filter(Boolean)
          .join('; ') || undefined
      }
      fila={(g, activo) => (
        <>
          <span className="font-medium">{g.id}</span>
          {conError(g.id) > 0 ? (
            <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Profesor que no puede impartir" />
          ) : (
            sinProfesor(g.id) > 0 && <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Sin profesor" />
          )}
          <span className={cn('ml-auto text-xs', !activo && 'text-muted-foreground')}>
            {g.semestre}.º · {g.alumnos} · {g.turno}
          </span>
        </>
      )}
    />
  )
}

/** Alumnos del grupo: entero de 1 o más. Cambiarlos puede pedir recalcular subgrupos (ver el aviso). */
function CampoAlumnos({ grupo, deshabilitado, onCambiar }: { grupo: Grupo; deshabilitado: boolean; onCambiar: (alumnos: number) => void }) {
  // Texto mientras se escribe; fuera de la edición se muestra el valor guardado.
  const [editando, setEditando] = useState<string | null>(null)
  const texto = editando ?? String(grupo.alumnos)
  const valido = validarAlumnos(texto) !== null
  return (
    <div className="ml-auto flex items-center gap-2">
      <Label htmlFor="grupo-alumnos" className="text-sm text-muted-foreground">
        Alumnos
      </Label>
      <Input
        id="grupo-alumnos"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        className="h-8 w-20"
        value={texto}
        disabled={deshabilitado}
        aria-invalid={!valido}
        onBlur={() => setEditando(null)}
        onChange={(e) => {
          setEditando(e.target.value)
          const n = validarAlumnos(e.target.value)
          if (n !== null) onCambiar(n)
        }}
      />
      {!valido && <span className="text-xs text-destructive">Entero de 1 o más.</span>}
    </div>
  )
}

/**
 * Formulario de grupo nuevo: semestre (de 3 a 8, con materias no optativas), turno y alumnos. La clave
 * sale sola: 9 + semestre + turno, con -2, -3… si ya existe.
 */
export function FormularioGrupo({
  proyecto,
  deshabilitado,
  onCrear,
  onCancelar,
}: {
  proyecto: Proyecto
  deshabilitado: boolean
  onCrear: (datos: { semestre: number; turno: TurnoGrupo; alumnos: number; materias: IdMateria[] }) => void
  onCancelar: () => void
}) {
  const semestres = semestresDisponibles(proyecto.materias)
  const [semestre, setSemestre] = useState<number | null>(semestres[0] ?? null)
  // Materias desmarcadas del semestre elegido; al cambiar de semestre se vuelven a marcar todas.
  const [desmarcadas, setDesmarcadas] = useState<IdMateria[]>([])
  const delSemestre = semestre === null ? [] : proyecto.materias.filter((m) => materiasDelSemestre(proyecto.materias, semestre).includes(m.id))
  const elegidas = delSemestre.filter((m) => !desmarcadas.includes(m.id)).map((m) => m.id)
  const [turno, setTurno] = useState<TurnoGrupo>('matutino')
  const [alumnos, setAlumnos] = useState('')
  const [intento, setIntento] = useState(false)
  const n = validarAlumnos(alumnos)
  const clave =
    semestre === null
      ? null
      : siguienteClave(
          semestre,
          turno,
          proyecto.grupos.map((g) => g.id),
        )
  return (
    <form
      className="space-y-3"
      aria-label="Nuevo grupo"
      onSubmit={(e) => {
        e.preventDefault()
        setIntento(true)
        if (semestre !== null && n !== null) onCrear({ semestre, turno, alumnos: n, materias: elegidas })
      }}
    >
      <h3 className="flex items-center gap-1.5 font-semibold leading-tight">
        Nuevo grupo
        <Ayuda texto="Lleva las materias marcadas de su semestre (después se pueden agregar optativas o de otros semestres), sin profesor y con subgrupos donde el grupo completo no cabe en ningún salón. Entra a las restricciones por grupos que agregan automáticamente los grupos nuevos de su turno (como Actividades ISyTE)." />
      </h3>
      {semestres.length === 0 ? (
        <p className="text-sm text-muted-foreground">El catálogo no tiene materias no optativas de 3.º a 9.º semestre: no se puede crear un grupo.</p>
      ) : (
        <>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Semestre</Label>
            <Select
              value={String(semestre)}
              onValueChange={(v) => {
                setSemestre(Number(v))
                setDesmarcadas([])
              }}
            >
              <SelectTrigger className="h-8 w-full" aria-label="Semestre">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {semestres.map((x) => (
                  <SelectItem key={x} value={String(x)}>
                    {x}.º
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <fieldset className="space-y-1" aria-label="Materias del grupo nuevo">
            <legend className="text-xs text-muted-foreground">
              Materias ({elegidas.length} de {delSemestre.length})
            </legend>
            {delSemestre.map((m) => (
              <label key={m.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={!desmarcadas.includes(m.id)}
                  onChange={(e) => setDesmarcadas(e.target.checked ? desmarcadas.filter((x) => x !== m.id) : [...desmarcadas, m.id])}
                />
                {m.nombre}
              </label>
            ))}
            {elegidas.length === 0 && <p className="text-xs text-muted-foreground">Sin materias; agrégalas después con Agregar materia al grupo.</p>}
          </fieldset>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Turno</Label>
            <Select value={turno} onValueChange={(v) => setTurno(v as TurnoGrupo)}>
              <SelectTrigger className="h-8 w-full" aria-label="Turno">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="matutino">Matutino</SelectItem>
                <SelectItem value="vespertino">Vespertino</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="nuevo-grupo-alumnos" className="text-xs text-muted-foreground">
              Alumnos
            </Label>
            <Input
              id="nuevo-grupo-alumnos"
              type="number"
              min={1}
              step={1}
              className="h-8 w-full"
              value={alumnos}
              aria-invalid={intento && n === null}
              onChange={(e) => setAlumnos(e.target.value)}
            />
            {intento && n === null && <p className="text-xs text-destructive">Entero de 1 o más.</p>}
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Clave</Label>
            <p className="text-sm font-semibold">{clave}</p>
          </div>
        </>
      )}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={deshabilitado || semestre === null}>
          Crear grupo
        </Button>
        <Button size="sm" type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

/** Confirmación para quitar un grupo: borra sus asignaciones y sus clases, fijas incluidas. */
export function ConfirmarQuitarGrupo({
  id,
  resumen,
  deshabilitado,
  onConfirmar,
  onCancelar,
}: {
  id: string
  resumen: ResumenQuitarGrupo
  deshabilitado?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}) {
  return (
    <Confirmacion titulo={`¿Quitar el grupo ${id}?`} confirmar={`Quitar ${id}`} deshabilitado={deshabilitado} onConfirmar={onConfirmar} onCancelar={onCancelar}>
      <p>
        Se borran sus {plural(resumen.asignaciones, 'asignación', 'asignaciones')} y sus {plural(resumen.clases, 'clase', 'clases')} del horario
        {resumen.fijas > 0 && <strong>, {plural(resumen.fijas, 'fija incluida', 'fijas incluidas')}</strong>}.
      </p>
      {resumen.restricciones.length > 0 && (
        <p>
          Sale de {resumen.restricciones.map((r) => `"${r.nombre}"`).join(', ')}; si una queda sin grupos, se conserva y, si agrega automáticamente los grupos nuevos de su turno, recibirá al próximo.
        </p>
      )}
    </Confirmacion>
  )
}

/** Formulario del panel para agregar materias a un grupo: las que no lleva, por semestre (el suyo primero), con las optativas marcadas. */
export function FormularioAgregarMaterias({
  proyecto,
  grupo,
  onAgregar,
  onCancelar,
}: {
  proyecto: Proyecto
  grupo: Grupo
  onAgregar: (materias: IdMateria[]) => void
  onCancelar: () => void
}) {
  const [elegidas, setElegidas] = useState<IdMateria[]>([])
  const secciones = materiasParaAgregar(proyecto, grupo)
  return (
    <form
      className="space-y-3"
      aria-label="Agregar materias al grupo"
      onSubmit={(e) => {
        e.preventDefault()
        if (elegidas.length > 0) onAgregar(proyecto.materias.filter((m) => elegidas.includes(m.id)).map((m) => m.id))
      }}
    >
      <h3 className="flex items-center gap-1.5 font-semibold leading-tight">
        Agregar materias al {grupo.id}
        <Ayuda texto="Se agregan sin profesor y con subgrupos donde el grupo completo no cabe en ningún salón." />
      </h3>
      {secciones.length === 0 && <p className="text-sm text-muted-foreground">El grupo ya lleva todas las materias del catálogo.</p>}
      {secciones.map(({ semestre, materias }) => (
        <fieldset key={semestre} className="space-y-1">
          <legend className="text-xs font-medium text-muted-foreground">
            {semestre}.º semestre{semestre === grupo.semestre && ' (el suyo)'}
          </legend>
          {materias.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={elegidas.includes(m.id)}
                onChange={(e) => setElegidas(e.target.checked ? [...elegidas, m.id] : elegidas.filter((x) => x !== m.id))}
              />
              {m.nombre}
              {m.optativa && <span className="text-xs text-muted-foreground">optativa</span>}
            </label>
          ))}
        </fieldset>
      ))}
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={elegidas.length === 0}>
          Agregar{elegidas.length > 0 && ` (${elegidas.length})`}
        </Button>
        <Button size="sm" type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

/** Confirmación para quitar una materia de un grupo: borra sus asignaciones y sus clases, fijas incluidas. */
export function ConfirmarQuitarMateria({
  grupo,
  nombre,
  resumen,
  deshabilitado,
  onConfirmar,
  onCancelar,
}: {
  grupo: string
  nombre: string
  resumen: ResumenQuitarMateria
  deshabilitado?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}) {
  return (
    <Confirmacion titulo={`¿Quitar ${nombre} del ${grupo}?`} confirmar="Quitar del grupo" deshabilitado={deshabilitado} onConfirmar={onConfirmar} onCancelar={onCancelar}>
      <p>
        Se borran del grupo: {plural(resumen.asignaciones, 'asignación', 'asignaciones')} y {plural(resumen.clases, 'clase', 'clases')} del horario
        {resumen.fijas > 0 && <strong>, {plural(resumen.fijas, 'fija incluida', 'fijas incluidas')}</strong>}.
      </p>
      <p>Los demás grupos no cambian. El Mapa curricular no la vuelve a agregar sola; para que regrese, usa Agregar materia al grupo.</p>
    </Confirmacion>
  )
}
