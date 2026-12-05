// Pantalla Salones (docs/contexto.md, sección 6): lista de salones y, del seleccionado, sus datos
// (edificio, tipo, capacidad, computadoras, proyector, virtual) y la cuadrícula para pintar las horas
// ocupadas por otros programas (`Salon.ocupado`; no hay "prefiere no"), con Restablecer. Las clases del
// horario actual se ven en azul y no se editan. Agrega salones (id escrito por el usuario, único) y los
// quita con confirmación: las fijas se reubican en otro salón libre o se quitan. El formulario de salón
// nuevo y la confirmación de quitar van en el panel derecho (`PanelSalones`). La lógica está en
// `src/lib/salones.ts`; el aviso de subgrupos, en `AvisoSubgrupos`.

import { useMemo, useState } from 'react'
import { Ban, CircleAlert, DoorClosed, DoorOpen, Eraser, Play, RotateCcw, TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AvisoSubgrupos } from '@/componentes/AvisoSubgrupos'
import { Confirmacion } from '@/componentes/Confirmacion'
import { Cuadricula, LeyendaCuadricula, type ColorBloque } from '@/componentes/cuadricula/Cuadricula'
import { ListaConBusqueda } from '@/componentes/ListaConBusqueda'
import { mismoSalon } from '@/lib/cambios'
import { useEvaluacion } from '@/lib/evaluacion'
import { NOMBRE_DIA, nombreClase, rangoHoras } from '@/lib/formato'
import { validarIdNuevo } from '@/lib/ids'
import { aplicarPincel, type Pincel } from '@/lib/pincel'
import {
  agregarSalon,
  cambiarSalon,
  eleccionesIniciales,
  eleccionesInvalidas,
  quitarSalon,
  restablecerSalon,
  resumenAvisoSalon,
  resumenQuitarSalon,
  salonesAlternativos,
  validarCapacidad,
  violacionesDelSalon,
  type ResumenAvisoSalon,
} from '@/lib/salones'
import { cn } from '@/lib/utils'
import { armarVista } from '@/lib/vista'
import type { Casilla, Proyecto, Salon, TipoSalon } from '@/modelo'
import { PANEL_SALONES_INICIAL, useInterfaz, type PanelSalones as EstadoPanelSalones } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

/** Las clases del horario se ven en azul en esta pantalla (no por materia). */
const AZUL: ColorBloque = { fondo: 'hsl(214 95% 90%)', borde: 'hsl(217 91% 50%)', texto: 'hsl(222 70% 25%)' }

const PINCELES: { pincel: Exclude<Pincel, 'prefiereNo'>; nombre: string; icono: typeof Ban; muestra: string; vista: string }[] = [
  { pincel: 'ocupado', nombre: 'Ocupado', icono: Ban, muestra: 'bg-red-500', vista: 'rgb(239 68 68 / 0.45)' },
  { pincel: 'borrar', nombre: 'Borrar', icono: Eraser, muestra: 'border bg-white', vista: 'rgb(255 255 255 / 0.9)' },
]

const TIPOS: Record<TipoSalon, string> = { aula: 'Aula', computo: 'Sala de cómputo', proyectos: 'Proyectos' }

/** Valor del select para "Quitar del horario" (Radix no acepta un valor vacío). */
const QUITAR = '__quitar__'

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

const abrirPanel = (cambio: Partial<EstadoPanelSalones>) => useInterfaz.getState().setPanelSalones({ ...PANEL_SALONES_INICIAL, ...cambio })

/** Selecciona un salón; una baja en confirmación se cierra (era de otro salón). */
function seleccionarSalon(id: string | null) {
  const ui = useInterfaz.getState()
  ui.verSalon(id)
  if (ui.panelSalones.quitando) ui.setPanelSalones({ ...ui.panelSalones, quitando: null })
}

/** Agrega el salón, lo deja seleccionado y cierra el panel. */
export function agregarSalonDesdePanel(nuevo: string, capacidad: number) {
  useProyecto.getState().actualizar((p) => agregarSalon(p, nuevo, capacidad))
  seleccionarSalon(nuevo)
  abrirPanel({})
}

/** Quita el salón con las elecciones de las fijas; queda seleccionado el siguiente. */
export function quitarSalonDesdePanel(quitando: NonNullable<EstadoPanelSalones['quitando']>) {
  const ui = useInterfaz.getState()
  const ids = useProyecto.getState().proyecto.salones.map((s) => s.id)
  const i = ids.indexOf(quitando.id)
  const resto = ids.filter((x) => x !== quitando.id)
  useProyecto.getState().actualizar((p) => quitarSalon(p, quitando.id, quitando.elegidos))
  seleccionarSalon(resto[Math.min(i, resto.length - 1)] ?? null)
  abrirPanel({})
  if (ui.vista.tipo === 'salon' && ui.vista.id === quitando.id) ui.verVista('salon', resto[0] ?? null)
  if (ui.claseSeleccionada && !useProyecto.getState().proyecto.horario.some((c) => c.id === ui.claseSeleccionada)) ui.seleccionarClase(null)
}

export function Salones() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const id = useInterfaz((e) => e.salonEditado)
  const alAbrir = useInterfaz((e) => e.proyectoAlAbrir.salones)
  const irA = useInterfaz((e) => e.irA)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const evaluacion = useEvaluacion()
  const [pincel, setPincel] = useState<Exclude<Pincel, 'prefiereNo'>>('ocupado')

  const salon = proyecto.salones.find((s) => s.id === id) ?? proyecto.salones[0] ?? null
  const vista = useMemo(() => armarVista(proyecto, 'salon', salon?.id ?? null, evaluacion.conChoque), [proyecto, salon?.id, evaluacion.conChoque])
  const bloques = useMemo(() => vista.bloques.map((b) => ({ ...b, color: AZUL })), [vista.bloques])
  const aviso = useMemo(
    () => (salon ? resumenAvisoSalon(violacionesDelSalon(evaluacion.resultado, salon.id, evaluacion.excluidas)) : []),
    [evaluacion, salon],
  )

  const botonAgregar = (
    <Button size="sm" variant="outline" disabled={corriendo} onClick={() => abrirPanel({ agregando: true })}>
      <DoorOpen /> Agregar salón
    </Button>
  )

  if (!salon) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Salones</h1>
        <p className="text-sm text-muted-foreground">Este proyecto no tiene salones.</p>
        {botonAgregar}
      </div>
    )
  }

  const { configuracion } = proyecto
  const previo = alAbrir.find((s) => s.id === salon.id)
  const cambiar = (cambio: Partial<Omit<Salon, 'id'>>) => actualizar((p) => cambiarSalon(p, salon.id, cambio))
  const pintar = (casillas: Casilla[]) => cambiar({ ocupado: aplicarPincel({ ocupado: salon.ocupado, prefiereNo: [] }, pincel, casillas).ocupado })

  return (
    <div className="grid grid-cols-[13rem_minmax(0,1fr)] gap-4">
      <ListaConBusqueda
        etiqueta="Salones"
        items={proyecto.salones}
        seleccionado={salon.id}
        onSeleccionar={seleccionarSalon}
        acciones={
          <>
            {botonAgregar}
            <Button
              size="sm"
              variant="outline"
              disabled={corriendo}
              onClick={() => abrirPanel({ quitando: { id: salon.id, elegidos: eleccionesIniciales(proyecto, salon.id) } })}
            >
              <DoorClosed /> Quitar salón
            </Button>
          </>
        }
        encabezado={
          <>
            <span>Salón</span>
            <span>capacidad</span>
          </>
        }
        fila={(s, activo) => (
          <>
            <span className="truncate font-medium">{s.id}</span>
            <span className={cn('ml-auto shrink-0 text-xs tabular-nums', !activo && 'text-muted-foreground')}>
              {s.virtual ? 'en línea' : `${s.capacidad}${s.capacidadPorConfirmar ? '?' : ''}${s.computadoras ? ' · cómputo' : ''}`}
            </span>
          </>
        )}
      />

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold">Salón {salon.id}</h1>
          <span className="text-sm text-muted-foreground">
            {plural(vista.bloques.length, 'clase', 'clases')} en el horario actual · {vista.horas} h
          </span>
        </div>

        {corriendo && (
          <Alert>
            <TriangleAlert />
            <AlertTitle>El algoritmo está corriendo; la edición se reactiva al terminar.</AlertTitle>
          </Alert>
        )}

        <DatosDelSalon key={salon.id} salon={salon} deshabilitado={corriendo} onCambiar={cambiar} />

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Pincel</Label>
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
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            disabled={corriendo || !previo || mismoSalon(salon, previo)}
            title={previo ? 'Regresa los datos y las horas ocupadas del salón a como estaban al abrir el proyecto' : 'Este salón no estaba al abrir el proyecto'}
            onClick={() => previo && actualizar((p) => restablecerSalon(p, previo))}
          >
            <RotateCcw /> Restablecer
          </Button>
        </div>

        {aviso.length > 0 && <AvisoDelSalon aviso={aviso} onEjecutar={() => irA('ejecutar')} />}
        <AvisoSubgrupos />

        <Cuadricula
          dias={configuracion.dias}
          horaInicio={configuracion.horaInicio}
          horaFin={configuracion.horaFin}
          bloques={bloques}
          sombras={vista.sombras}
          pintar={{ onPintar: pintar, colorVista: PINCELES.find((p) => p.pincel === pincel)!.vista, deshabilitado: corriendo }}
        />
        <LeyendaCuadricula tipos={['restriccion', 'ocupado']} />
        <p className="text-xs text-muted-foreground">
          Rojo: horas ocupadas por otro programa. Clic o arrastre para pintar casillas; clic en un día o en una hora para la columna o la fila completa. Las clases (azul)
          no se editan aquí.
        </p>
      </div>
    </div>
  )
}

/** Contenido del panel derecho en Salones: el formulario de salón nuevo o la confirmación de quitar uno, con la reubicación de las fijas. */
export function PanelSalones() {
  const panel = useInterfaz((e) => e.panelSalones)
  const proyecto = useProyecto((e) => e.proyecto)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const quitando = panel.quitando && proyecto.salones.some((s) => s.id === panel.quitando!.id) ? panel.quitando : null
  if (!panel.agregando && !quitando) {
    return <p className="pt-2 text-sm text-muted-foreground">Usa Agregar salón o Quitar salón; el formulario aparece aquí.</p>
  }
  return (
    <div className="space-y-3 pt-2">
      {corriendo && <p className="text-sm text-muted-foreground">El algoritmo está corriendo; la edición se reactiva al terminar.</p>}
      {panel.agregando && (
        <fieldset disabled={corriendo} className="min-w-0">
          <FormularioSalon existentes={proyecto.salones.map((s) => s.id)} deshabilitado={corriendo} onAgregar={agregarSalonDesdePanel} onCancelar={() => abrirPanel({})} />
        </fieldset>
      )}
      {quitando && (
        <ConfirmarQuitarSalon
          proyecto={proyecto}
          id={quitando.id}
          elegidos={quitando.elegidos}
          deshabilitado={corriendo}
          onElegir={(clase, destino) => abrirPanel({ quitando: { id: quitando.id, elegidos: { ...quitando.elegidos, [clase]: destino } } })}
          onConfirmar={() => quitarSalonDesdePanel(quitando)}
          onCancelar={() => abrirPanel({})}
        />
      )}
    </div>
  )
}

/** Datos editables del salón. El id solo se escribe al crearlo. */
function DatosDelSalon({ salon, deshabilitado, onCambiar }: { salon: Salon; deshabilitado: boolean; onCambiar: (cambio: Partial<Omit<Salon, 'id'>>) => void }) {
  // Texto mientras se escribe; fuera de la edición se muestra la capacidad guardada (así Restablecer se ve).
  const [editando, setEditando] = useState<string | null>(null)
  const capacidad = editando ?? String(salon.capacidad)
  const capacidadValida = salon.virtual || validarCapacidad(capacidad) !== null
  const casilla = (campo: 'computadoras' | 'proyector' | 'virtual', etiqueta: string, ayuda?: string) => (
    <label className="flex items-center gap-2 text-sm" title={ayuda}>
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={!!salon[campo]}
        disabled={deshabilitado}
        onChange={(e) => onCambiar({ [campo]: e.target.checked })}
      />
      {etiqueta}
    </label>
  )
  return (
    <section className="flex flex-wrap items-end gap-3 rounded-md border p-3" aria-label="Datos del salón">
      <div className="space-y-1">
        <Label htmlFor="salon-edificio" className="text-xs text-muted-foreground">
          Edificio
        </Label>
        <Input id="salon-edificio" className="h-8 w-28" value={salon.edificio} disabled={deshabilitado} onChange={(e) => onCambiar({ edificio: e.target.value })} />
      </div>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">Tipo</Label>
        <Select value={salon.tipo} onValueChange={(v) => onCambiar({ tipo: v as TipoSalon })} disabled={deshabilitado}>
          <SelectTrigger className="h-8 w-40" aria-label="Tipo de salón">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(TIPOS) as TipoSalon[]).map((t) => (
              <SelectItem key={t} value={t}>
                {TIPOS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="salon-capacidad" className="text-xs text-muted-foreground">
          Capacidad{salon.capacidadPorConfirmar && <span className="text-amber-700"> (por confirmar)</span>}
        </Label>
        <Input
          id="salon-capacidad"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          className="h-8 w-24"
          value={salon.virtual ? '' : capacidad}
          placeholder={salon.virtual ? 'sin límite' : undefined}
          disabled={deshabilitado || salon.virtual}
          aria-invalid={!capacidadValida}
          onBlur={() => setEditando(null)}
          onChange={(e) => {
            setEditando(e.target.value)
            const n = validarCapacidad(e.target.value)
            if (n !== null) onCambiar({ capacidad: n })
          }}
        />
        {!capacidadValida && <p className="text-xs text-destructive">Entero de 1 o más.</p>}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 pb-1.5">
        {casilla('computadoras', 'Computadoras', 'Necesarias para los laboratorios de las materias que piden cómputo')}
        {casilla('proyector', 'Proyector')}
        {casilla('virtual', 'Virtual (en línea)', 'Sin límite de capacidad ni choques de salón; el algoritmo no coloca clases nuevas aquí')}
      </div>
    </section>
  )
}

/** Formulario para agregar un salón: id único y capacidad. */
function FormularioSalon({
  existentes,
  deshabilitado,
  onAgregar,
  onCancelar,
}: {
  existentes: readonly string[]
  deshabilitado: boolean
  onAgregar: (id: string, capacidad: number) => void
  onCancelar: () => void
}) {
  const [id, setId] = useState('')
  const [capacidad, setCapacidad] = useState('')
  const [intento, setIntento] = useState(false)
  const errorId = validarIdNuevo(id, existentes)
  const n = validarCapacidad(capacidad)
  return (
    <form
      className="space-y-3"
      aria-label="Agregar salón"
      onSubmit={(e) => {
        e.preventDefault()
        setIntento(true)
        if (!errorId && n !== null) onAgregar(id, n)
      }}
    >
      <h3 className="font-semibold leading-tight">Agregar salón</h3>
      <div className="space-y-1">
        <Label htmlFor="nuevo-salon-id" className="text-xs text-muted-foreground">
          Id del salón
        </Label>
        <Input id="nuevo-salon-id" className="h-8 w-full" placeholder="p. ej. E45-302" value={id} aria-invalid={intento && !!errorId} onChange={(e) => setId(e.target.value)} />
        {intento && errorId && <p className="text-xs text-destructive">{errorId}</p>}
      </div>
      <div className="space-y-1">
        <Label htmlFor="nuevo-salon-capacidad" className="text-xs text-muted-foreground">
          Capacidad
        </Label>
        <Input
          id="nuevo-salon-capacidad"
          type="number"
          min={1}
          step={1}
          className="h-8 w-full"
          value={capacidad}
          aria-invalid={intento && n === null}
          onChange={(e) => setCapacidad(e.target.value)}
        />
        {intento && n === null && <p className="text-xs text-destructive">Entero de 1 o más.</p>}
      </div>
      <p className="text-xs text-muted-foreground">Se crea como aula con proyector, sin computadoras y libre toda la semana; los demás datos se editan después.</p>
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={deshabilitado}>
          Agregar
        </Button>
        <Button size="sm" type="button" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

/**
 * Confirmación para quitar un salón: las clases no fijas salen del horario y cada fija se mueve a otro
 * salón libre a esa hora (conserva día y hora y sigue fija) o se quita.
 */
export function ConfirmarQuitarSalon({
  proyecto,
  id,
  elegidos,
  deshabilitado,
  onElegir,
  onConfirmar,
  onCancelar,
}: {
  proyecto: Proyecto
  id: string
  elegidos: Readonly<Record<string, string | null>>
  deshabilitado?: boolean
  onElegir: (clase: string, salon: string | null) => void
  onConfirmar: () => void
  onCancelar: () => void
}) {
  const r = resumenQuitarSalon(proyecto, id)
  const invalidas = new Set(eleccionesInvalidas(proyecto, id, elegidos))
  const nombreMateria = (m: string) => proyecto.materias.find((x) => x.id === m)?.nombre ?? m
  return (
    <Confirmacion
      titulo={`¿Quitar el salón ${id}?`}
      confirmar={`Quitar ${id}`}
      deshabilitado={deshabilitado || invalidas.size > 0}
      onConfirmar={onConfirmar}
      onCancelar={onCancelar}
    >
      <p>
        {r.noFijas.length === 0
          ? 'No tiene clases no fijas en el horario.'
          : `${plural(r.noFijas.length, 'clase no fija sale', 'clases no fijas salen')} del horario; vuelve a ejecutar para programarlas.`}
        {r.grupos.length > 0 && ` Deja de ser el salón preferido de ${r.grupos.join(', ')}.`}
        {r.restricciones.length > 0 && ` Sale de ${r.restricciones.map((x) => `"${x.nombre}"`).join(', ')} (si una queda sin salones, se conserva sin aplicar a nadie).`}
      </p>
      {r.fijas.length > 0 && (
        <div className="space-y-1.5">
          <p>
            {r.fijas.length === 1 ? 'Tiene 1 clase fija' : `Tiene ${r.fijas.length} clases fijas`}. Elige a dónde va cada una (conserva día y hora y sigue fija); solo se
            ofrecen salones que cumplen capacidad y equipo y están libres a esa hora.
          </p>
          <ul className="space-y-1.5">
            {r.fijas.map((c) => {
              const opciones = salonesAlternativos(proyecto, c, id, elegidos)
              const actual = elegidos[c.id] ?? null
              return (
                <li key={c.id} className="space-y-1">
                  <span className="block">
                    {nombreClase(c.grupo, nombreMateria(c.materia), c.componente, c.subgrupo)} · {NOMBRE_DIA[c.dia]} {rangoHoras(c.hora, c.duracion)}
                  </span>
                  <Select value={actual ?? QUITAR} onValueChange={(v) => onElegir(c.id, v === QUITAR ? null : v)} disabled={deshabilitado}>
                    <SelectTrigger className={cn('h-8 w-full', invalidas.has(c.id) && 'border-destructive')} aria-label={`Destino de ${c.id}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={QUITAR}>Quitar del horario</SelectItem>
                      {actual && !opciones.some((s) => s.id === actual) && <SelectItem value={actual}>{actual} (ya no está libre)</SelectItem>}
                      {opciones.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.id}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {opciones.length === 0 && <span className="block text-xs text-muted-foreground">Ningún salón libre cumple: se quitará del horario.</span>}
                  {invalidas.has(c.id) && <span className="block text-xs text-destructive">Ese salón ya no está libre a esa hora.</span>}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Confirmacion>
  )
}

function AvisoDelSalon({ aviso, onEjecutar }: { aviso: readonly ResumenAvisoSalon[]; onEjecutar: () => void }) {
  const texto: Record<ResumenAvisoSalon['regla'], (a: ResumenAvisoSalon) => string> = {
    salonOcupado: (a) => `${plural(a.clases, 'clase', 'clases')} en horas ocupadas por otro programa (${a.horas} h).`,
    capacidad: (a) => `${plural(a.clases, 'clase', 'clases')} con más alumnos que la capacidad (${a.horas} h).`,
    computadoras: (a) => `${plural(a.clases, 'laboratorio', 'laboratorios')} que piden computadoras y el salón no las tiene (${a.horas} h).`,
    proyector: (a) => `${plural(a.clases, 'clase', 'clases')} que piden proyector y el salón no lo tiene (${a.horas} h).`,
  }
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>El horario actual tiene clases que ya no caben en este salón o en horas ocupadas</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {aviso.map((a) => (
            <li key={a.regla}>{texto[a.regla](a)}</li>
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
