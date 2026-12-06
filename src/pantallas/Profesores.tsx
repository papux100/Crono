// Pantalla Profesores (docs/contexto.md, sección 6): lista de profesores con sus horas asignadas
// contra las disponibles, y la cuadrícula semanal del seleccionado para pintar su disponibilidad
// (No disponible → `ocupado`, Prefiere no → `prefiereNo`, Borrar), con `maxHorasDia` y Restablecer.
// También agrega profesores (el siguiente P##) y los quita con confirmación: sus asignaciones y
// clases quedan sin profesor (`src/lib/profesores.ts`).
// Las clases del horario actual se ven encima en azul y no se editan. Los cambios van al store, así
// que se respaldan en localStorage y salen en Guardar.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Ban, CircleAlert, CircleCheck, Clock, Eraser, Play, RotateCcw, TriangleAlert, UserMinus, UserPlus } from 'lucide-react'
import { revisarDisponibilidadProfesores, type RevisionProfesor } from '@/algoritmo/factibilidad'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Ayuda } from '@/componentes/Ayuda'
import { Cuadricula, LeyendaCuadricula } from '@/componentes/cuadricula/Cuadricula'
import { Confirmacion } from '@/componentes/Confirmacion'
import { ListaConBusqueda } from '@/componentes/ListaConBusqueda'
import { materiasAsignadas, puedeImpartir } from '@/lib/asignaciones'
import { useEvaluacion } from '@/lib/evaluacion'
import {
  agregarProfesor,
  cambiarNombreProfesor,
  conNombresDeProfesor,
  nombreProfesor,
  quitarProfesor,
  resumenQuitarProfesor,
  vecinoAlQuitar,
  type ResumenQuitarProfesor,
} from '@/lib/profesores'
import { aplicarPincel, mismosDatosProfesor, resumenAviso, violacionesDelProfesor, type Pincel, type ResumenAviso } from '@/lib/pincel'
import { cn } from '@/lib/utils'
import { AZUL_CLASE, VISTA_BORRAR } from '@/lib/colores'
import { armarVista } from '@/lib/vista'
import type { Casilla, Materia, Profesor, Proyecto } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

/** Las clases del horario se ven en azul en esta pantalla (no por materia). */
const AZUL = AZUL_CLASE

const PINCELES: { pincel: Pincel; nombre: string; icono: typeof Ban; muestra: string; vista: string }[] = [
  { pincel: 'ocupado', nombre: 'No disponible', icono: Ban, muestra: 'bg-red-500', vista: 'rgb(239 68 68 / 0.45)' },
  { pincel: 'prefiereNo', nombre: 'Prefiere no', icono: Clock, muestra: 'bg-amber-500', vista: 'rgb(245 158 11 / 0.5)' },
  { pincel: 'borrar', nombre: 'Borrar', icono: Eraser, muestra: 'border bg-background', vista: VISTA_BORRAR },
]

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function Profesores() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const id = useInterfaz((e) => e.profesorEditado)
  const verProfesor = useInterfaz((e) => e.verProfesor)
  const alAbrir = useInterfaz((e) => e.proyectoAlAbrir.profesores)
  const irA = useInterfaz((e) => e.irA)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const evaluacion = useEvaluacion()
  const [pincel, setPincel] = useState<Pincel>('ocupado')
  /** Profesor cuya baja se está confirmando. */
  const [confirmando, setConfirmando] = useState<string | null>(null)

  const revisiones = useMemo(() => revisarDisponibilidadProfesores(proyecto), [proyecto])
  const profesor = proyecto.profesores.find((p) => p.id === id) ?? proyecto.profesores[0] ?? null
  const revision = revisiones.find((r) => r.profesor === profesor?.id)
  const vista = useMemo(() => armarVista(proyecto, 'profesor', profesor?.id ?? null, evaluacion.conChoque), [proyecto, profesor?.id, evaluacion.conChoque])
  const bloques = useMemo(() => vista.bloques.map((b) => ({ ...b, color: AZUL })), [vista.bloques])
  const aviso = useMemo(
    () => (profesor ? resumenAviso(violacionesDelProfesor(evaluacion.resultado, profesor.id, evaluacion.excluidas)) : []),
    [evaluacion, profesor],
  )

  const agregar = () => {
    let nuevo: string | null = null
    actualizar((p) => {
      const r = agregarProfesor(p)
      nuevo = r.id
      return r.proyecto
    })
    verProfesor(nuevo)
    setConfirmando(null)
  }
  const botonAgregar = (
    <Button size="sm" variant="outline" disabled={corriendo} onClick={agregar}>
      <UserPlus /> Agregar profesor
    </Button>
  )

  if (!profesor) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Profesores</h1>
        <p className="text-sm text-muted-foreground">
          Este proyecto no tiene profesores. Agrega uno, carga el ejemplo sintético o abre un proyecto con profesores.
        </p>
        {botonAgregar}
      </div>
    )
  }

  const quitar = (id: string) => {
    const ui = useInterfaz.getState()
    const vecino = vecinoAlQuitar(
      proyecto.profesores.map((p) => p.id),
      id,
    )
    actualizar((p) => quitarProfesor(p, id))
    verProfesor(vecino)
    if (ui.vista.tipo === 'profesor' && ui.vista.id === id) ui.verVista('profesor', useProyecto.getState().proyecto.profesores[0]?.id ?? null)
    setConfirmando(null)
  }

  const { configuracion } = proyecto
  const limiteHoras = configuracion.horaFin - configuracion.horaInicio
  const previo = alAbrir.find((p) => p.id === profesor.id)
  const cambiarProfesor = (cambio: (p: Profesor) => Profesor) =>
    actualizar((p) => ({ ...p, profesores: p.profesores.map((x) => (x.id === profesor.id ? cambio(x) : x)) }))
  const pintar = (casillas: Casilla[]) => cambiarProfesor((p) => ({ ...p, ...aplicarPincel(p, pincel, casillas) }))
  const ponerMaximo = (max: number | null) =>
    cambiarProfesor(({ maxHorasDia: _anterior, ...resto }) => (max === null ? resto : { ...resto, maxHorasDia: max }))
  // Restablecer regresa todos los datos del profesor (nombre, disponibilidad, máximo y materias) a la copia al abrir.
  const restablecer = () => previo && cambiarProfesor(() => structuredClone(previo))
  const ponerMaterias = (materias: string[] | null) =>
    cambiarProfesor(({ materias: _anterior, ...resto }) => (materias === null ? resto : { ...resto, materias }))

  return (
    <div className="grid grid-cols-[13rem_minmax(0,1fr)] gap-4">
      <ListaProfesores
        profesores={proyecto.profesores}
        revisiones={revisiones}
        seleccionado={profesor.id}
        onSeleccionar={(id) => {
          verProfesor(id)
          setConfirmando(null)
        }}
        acciones={
          <>
            {botonAgregar}
            <Button size="sm" variant="outline" disabled={corriendo} onClick={() => setConfirmando(profesor.id)}>
              <UserMinus /> Quitar profesor
            </Button>
          </>
        }
      />

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold">Profesor {nombreProfesor(proyecto.profesores, profesor.id)}</h1>
          <span className="text-sm text-muted-foreground">
            {plural(vista.bloques.length, 'clase', 'clases')} en el horario actual · {vista.horas} h
          </span>
        </div>
        <CampoNombre
          key={`${profesor.id}:${profesor.nombre ?? ''}`}
          valor={profesor.nombre ?? ''}
          deshabilitado={corriendo}
          // Contra el nombre vigente: al desmontarse, el campo puede traer el valor de antes de guardar.
          onCambiar={(texto) =>
            actualizar((p) => {
              const actual = p.profesores.find((x) => x.id === profesor.id)
              return !actual || (actual.nombre ?? '') === texto.trim() ? p : cambiarNombreProfesor(p, profesor.id, texto)
            })
          }
        />

        {confirmando === profesor.id && (
          <ConfirmarQuitarProfesor
            id={profesor.id}
            nombre={nombreProfesor(proyecto.profesores, profesor.id)}
            resumen={resumenQuitarProfesor(proyecto, profesor.id)}
            deshabilitado={corriendo}
            onConfirmar={() => quitar(profesor.id)}
            onCancelar={() => setConfirmando(null)}
          />
        )}

        {corriendo && (
          <Alert>
            <TriangleAlert />
            <AlertTitle>El algoritmo está corriendo; la edición se reactiva al terminar.</AlertTitle>
          </Alert>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="flex items-center gap-1 text-xs text-muted-foreground">
              Pincel
              <Ayuda texto="Clic o arrastre para pintar casillas; clic en un día o en una hora para la columna o la fila completa. Las clases (azul) no se editan aquí." />
            </Label>
            <div className="flex gap-1" role="radiogroup" aria-label="Pincel">
              {PINCELES.map(({ pincel: p, nombre, icono: Icono, muestra }) => (
                <Button
                  key={p}
                  size="sm"
                  role="radio"
                  aria-checked={pincel === p}
                  variant={pincel === p ? 'default' : 'outline'}
                  disabled={corriendo}
                  onClick={() => setPincel(p)}
                >
                  <span className={cn('inline-block size-3 rounded-sm', muestra)} />
                  <Icono />
                  {nombre}
                </Button>
              ))}
            </div>
          </div>
          <CampoMaxHoras
            key={`${profesor.id}:${profesor.maxHorasDia ?? ''}`}
            valor={profesor.maxHorasDia}
            limite={limiteHoras}
            deshabilitado={corriendo}
            onCambiar={ponerMaximo}
          />
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={corriendo || !previo || mismosDatosProfesor(profesor, previo)}
            title={previo ? 'Regresa el nombre, la disponibilidad, el máximo de horas y las materias a como estaban al abrir el proyecto' : 'Este profesor no estaba al abrir el proyecto'}
            onClick={restablecer}
          >
            <RotateCcw /> Restablecer
          </Button>
        </div>

        {aviso.length > 0 && <AvisoViolaciones aviso={aviso} max={profesor.maxHorasDia} onEjecutar={() => irA('ejecutar')} />}

        <Cuadricula
          dias={configuracion.dias}
          horaInicio={configuracion.horaInicio}
          horaFin={configuracion.horaFin}
          bloques={bloques}
          sombras={vista.sombras}
          pintar={{ onPintar: pintar, colorVista: PINCELES.find((p) => p.pincel === pincel)!.vista, deshabilitado: corriendo }}
        />
        <LeyendaCuadricula tipos={['restriccion', 'ocupado', 'prefiereNo']} />

        {revision && <RevisionDelProfesor revision={{ ...revision, mensaje: conNombresDeProfesor(revision.mensaje, proyecto.profesores) }} />}

        <MateriasQuePuedeImpartir proyecto={proyecto} profesor={profesor} deshabilitado={corriendo} onCambiar={ponerMaterias} />
      </div>
    </div>
  )
}

function MarcaNivel({ nivel }: { nivel: RevisionProfesor['nivel'] }) {
  if (nivel === 'error') return <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Sin margen" />
  if (nivel === 'aviso') return <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Poco margen" />
  return null
}

/** Confirmación para quitar un profesor: cuántas asignaciones y clases quedan sin profesor. */
export function ConfirmarQuitarProfesor({
  id,
  nombre = id,
  resumen,
  deshabilitado,
  onConfirmar,
  onCancelar,
}: {
  id: string
  /** "P05 · Ana" o el id. */
  nombre?: string
  resumen: ResumenQuitarProfesor
  deshabilitado?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}) {
  return (
    <Confirmacion titulo={`¿Quitar a ${nombre}?`} confirmar={`Quitar ${id}`} deshabilitado={deshabilitado} onConfirmar={onConfirmar} onCancelar={onCancelar}>
      <p>
        {resumen.asignaciones === 0
          ? 'No tiene asignaciones.'
          : `Tiene ${plural(resumen.asignaciones, 'asignación', 'asignaciones')} (${plural(resumen.clases, 'clase', 'clases')} en el horario${resumen.fijas ? `, ${resumen.fijas} fijas` : ''}); quedarán sin profesor. Las clases no se mueven.`}
      </p>
      {resumen.restricciones.length > 0 && (
        <p>
          Sale de {resumen.restricciones.length === 1 ? 'la restricción' : 'las restricciones'} {resumen.restricciones.map((r) => `"${r.nombre}"`).join(', ')}
          {resumen.restricciones.some((r) => r.aplicaA.tipo === 'profesores' && r.aplicaA.ids.length === 1) && '; si una queda sin profesores, se conserva sin aplicar a nadie'}.
        </p>
      )}
    </Confirmacion>
  )
}

function ListaProfesores({
  profesores,
  revisiones,
  seleccionado,
  onSeleccionar,
  acciones,
}: {
  profesores: readonly Profesor[]
  revisiones: readonly RevisionProfesor[]
  seleccionado: string
  onSeleccionar: (id: string) => void
  acciones: React.ReactNode
}) {
  const porId = new Map(revisiones.map((r) => [r.profesor, r]))
  return (
    <ListaConBusqueda
      etiqueta="Profesores"
      items={profesores}
      seleccionado={seleccionado}
      onSeleccionar={onSeleccionar}
      acciones={acciones}
      encabezado={
        <>
          <span>Profesor</span>
          <span title="Horas asignadas / horas disponibles en la semana">asignadas / disponibles</span>
        </>
      }
      titulo={(p) => {
        const mensaje = porId.get(p.id)?.mensaje
        return mensaje && conNombresDeProfesor(mensaje, profesores)
      }}
      textoBusqueda={(p) => p.nombre}
      fila={(p, activo) => {
        const r = porId.get(p.id)
        return (
          <>
            <span className="shrink-0 font-medium">{p.id}</span>
            {p.nombre && <span className={cn('min-w-0 truncate text-xs', !activo && 'text-muted-foreground')}>{p.nombre}</span>}
            {r && <MarcaNivel nivel={r.nivel} />}
            <span className={cn('ml-auto shrink-0 tabular-nums', !activo && 'text-muted-foreground')}>{r ? `${r.horas} / ${r.casillas} h` : '—'}</span>
          </>
        )
      }}
    />
  )
}

/**
 * Nombre del profesor (opcional). Se guarda al salir del campo o con Enter, sin espacios en los
 * extremos; vacío lo quita. El id no cambia. También se guarda si el campo se desactiva (empieza una
 * corrida) o se desmonta (otra pantalla u otro profesor) sin haber salido de él: en esos casos el
 * navegador no siempre manda el blur.
 */
function CampoNombre({ valor, deshabilitado, onCambiar }: { valor: string; deshabilitado: boolean; onCambiar: (texto: string) => void }) {
  const [texto, setTexto] = useState(valor)
  const guardar = () => texto.trim() !== valor && onCambiar(texto)
  // Lo más reciente, para guardar desde los efectos sin depender de cada tecla.
  const ultimo = useRef(guardar)
  useEffect(() => {
    ultimo.current = guardar
  })
  useEffect(() => () => void ultimo.current(), [])
  useEffect(() => {
    if (deshabilitado) ultimo.current()
  }, [deshabilitado])
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="profesor-nombre" className="text-xs text-muted-foreground">
        Nombre
      </Label>
      <Ayuda texto="Se ve junto al código en toda la app (P05 · Nombre); en las tarjetas de la cuadrícula, solo el nombre." />
      <Input
        id="profesor-nombre"
        className="h-8 w-72"
        placeholder="Opcional"
        value={texto}
        disabled={deshabilitado}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => e.key === 'Enter' && guardar()}
      />
    </div>
  )
}

/** `maxHorasDia`: entero de 1 a las horas del día configurado; vacío = sin límite. */
function CampoMaxHoras({
  valor,
  limite,
  deshabilitado,
  onCambiar,
}: {
  valor: number | undefined
  limite: number
  deshabilitado: boolean
  onCambiar: (max: number | null) => void
}) {
  const [texto, setTexto] = useState(valor === undefined ? '' : String(valor))
  const n = Number(texto)
  const valido = texto.trim() === '' || (Number.isInteger(n) && n >= 1 && n <= limite)
  const cambiar = (nuevo: string) => {
    setTexto(nuevo)
    const x = Number(nuevo)
    if (nuevo.trim() === '') onCambiar(null)
    else if (Number.isInteger(x) && x >= 1 && x <= limite) onCambiar(x)
  }
  return (
    <div className="space-y-1">
      <Label htmlFor="max-horas-dia" className="text-xs text-muted-foreground">
        Máximo de horas por día
      </Label>
      <Input
        id="max-horas-dia"
        type="number"
        min={1}
        max={limite}
        step={1}
        inputMode="numeric"
        placeholder="Sin límite"
        className="h-8 w-32"
        value={texto}
        disabled={deshabilitado}
        aria-invalid={!valido}
        onChange={(e) => cambiar(e.target.value)}
      />
      {!valido && <p className="text-xs text-destructive">Entero de 1 a {limite}; vacío = sin límite.</p>}
    </div>
  )
}

function AvisoViolaciones({ aviso, max, onEjecutar }: { aviso: readonly ResumenAviso[]; max: number | undefined; onEjecutar: () => void }) {
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>El horario actual no respeta la disponibilidad de este profesor</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {aviso.map((a) => (
            <li key={a.regla}>
              {a.regla === 'disponibilidadProfesor'
                ? `${plural(a.clases, 'clase', 'clases')} en horas no disponibles (${a.horas} h).`
                : `${a.horas} h por encima del máximo de ${max ?? '?'} h por día en ${plural(a.dias, 'día', 'días')} (${plural(a.clases, 'clase', 'clases')}).`}
            </li>
          ))}
        </ul>
        <p>Las clases no se mueven solas: vuelve a generar el horario para acomodarlas.</p>
        <Button size="sm" variant="outline" className="mt-1 text-foreground" onClick={onEjecutar}>
          <Play /> Ir a Ejecutar
        </Button>
      </AlertDescription>
    </Alert>
  )
}

function RevisionDelProfesor({ revision }: { revision: RevisionProfesor }) {
  const Icono = revision.nivel === 'error' ? CircleAlert : revision.nivel === 'aviso' ? TriangleAlert : CircleCheck
  const color = revision.nivel === 'error' ? 'text-destructive' : revision.nivel === 'aviso' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
  const titulo = revision.nivel === 'error' ? 'Sus horas no caben' : revision.nivel === 'aviso' ? 'Caben con poco margen' : 'Sus horas caben'
  return (
    <div className="flex items-start gap-2 rounded-md border p-3 text-sm">
      <Icono className={cn('mt-0.5 size-4 shrink-0', color)} />
      <div>
        <div className="font-medium">Revisión de disponibilidad: {titulo}</div>
        <div className="text-muted-foreground">{revision.mensaje}</div>
      </div>
    </div>
  )
}

/**
 * Materias que puede impartir (`Profesor.materias`). Con el interruptor encendido no hay lista y puede
 * impartir cualquiera; al apagarlo, la lista empieza con las materias que hoy tiene asignadas. Una
 * lista vacía se conserva: no puede impartir ninguna.
 */
function MateriasQuePuedeImpartir({
  proyecto,
  profesor,
  deshabilitado,
  onCambiar,
}: {
  proyecto: Proyecto
  profesor: Profesor
  deshabilitado: boolean
  onCambiar: (materias: string[] | null) => void
}) {
  const cualquiera = profesor.materias === undefined
  const asignadas = new Set(materiasAsignadas(proyecto, profesor.id))
  const marcadas = new Set(profesor.materias ?? [])
  // Se guarda en el orden de proyecto.materias.
  const guardar = (nuevas: Set<string>) => onCambiar(proyecto.materias.filter((m) => nuevas.has(m.id)).map((m) => m.id))
  const conjunto = (cambio: (s: Set<string>) => void) => {
    const s = new Set(marcadas)
    cambio(s)
    guardar(s)
  }
  const porSemestre = new Map<number, Materia[]>()
  for (const m of proyecto.materias) porSemestre.set(m.semestre, [...(porSemestre.get(m.semestre) ?? []), m])
  const semestres = [...porSemestre.keys()].sort((a, b) => a - b)
  const noPermitidas = [...asignadas].filter((m) => !puedeImpartir(profesor, m)).length

  return (
    <section className="space-y-3 rounded-md border p-3" aria-label="Materias que puede impartir">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">Materias que puede impartir</h2>
        <button
          type="button"
          role="switch"
          aria-checked={cualquiera}
          disabled={deshabilitado}
          onClick={() => onCambiar(cualquiera ? materiasAsignadas(proyecto, profesor.id) : null)}
          className="flex items-center gap-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={cn('relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors', cualquiera ? 'bg-primary' : 'bg-input')}>
            <span className={cn('absolute top-0.5 size-4 rounded-full bg-background shadow transition-transform', cualquiera ? 'translate-x-4' : 'translate-x-0.5')} />
          </span>
          Puede impartir cualquier materia
        </button>
        {!cualquiera && (
          <span className="text-sm text-muted-foreground">
            {plural(marcadas.size, 'materia marcada', 'materias marcadas')}
            {noPermitidas > 0 && <span className="text-destructive"> · {plural(noPermitidas, 'asignada no permitida', 'asignadas no permitidas')}</span>}
          </span>
        )}
      </div>

      {!cualquiera && (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {semestres.map((semestre) => {
            const materias = porSemestre.get(semestre)!
            return (
              <fieldset key={semestre} className="space-y-1" disabled={deshabilitado}>
                <legend className="flex w-full items-center gap-2 text-sm font-medium">
                  {semestre}.º semestre
                  <span className="ml-auto flex gap-1 text-xs font-normal">
                    <button type="button" disabled={deshabilitado} className="underline disabled:no-underline" onClick={() => conjunto((s) => materias.forEach((m) => s.add(m.id)))}>
                      Todas
                    </button>
                    <span className="text-muted-foreground">·</span>
                    <button type="button" disabled={deshabilitado} className="underline disabled:no-underline" onClick={() => conjunto((s) => materias.forEach((m) => s.delete(m.id)))}>
                      Ninguna
                    </button>
                  </span>
                </legend>
                {materias.map((m) => {
                  const asignada = asignadas.has(m.id)
                  return (
                    <label key={m.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={marcadas.has(m.id)}
                        onChange={(e) => conjunto((s) => (e.target.checked ? s.add(m.id) : s.delete(m.id)))}
                      />
                      <span className="truncate">{m.nombre}</span>
                      {m.optativa && <span className="text-xs text-muted-foreground">optativa</span>}
                      {asignada && (
                        <span
                          className={cn('ml-auto shrink-0 rounded-sm px-1 text-[10px] font-medium', marcadas.has(m.id) ? 'bg-muted text-muted-foreground' : 'bg-destructive/15 text-destructive')}
                          title={marcadas.has(m.id) ? 'La imparte hoy en algún grupo' : 'La imparte hoy pero no está permitida: error en la validación previa'}
                        >
                          asignada
                        </span>
                      )}
                    </label>
                  )
                })}
              </fieldset>
            )
          })}
        </div>
      )}
    </section>
  )
}
