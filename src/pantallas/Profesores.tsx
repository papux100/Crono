// Pantalla Profesores (docs/contexto.md, sección 6): lista de profesores con sus horas asignadas
// contra las disponibles, y la cuadrícula semanal del seleccionado para pintar su disponibilidad
// (No disponible → `ocupado`, Prefiere no → `prefiereNo`, Borrar), con `maxHorasDia` y Restablecer.
// Las clases del horario actual se ven encima en azul y no se editan. Los cambios van al store, así
// que se respaldan en localStorage y salen en Guardar.

import { useMemo, useState } from 'react'
import { Ban, CircleAlert, CircleCheck, Clock, Eraser, Play, RotateCcw, TriangleAlert } from 'lucide-react'
import { revisarDisponibilidadProfesores, type RevisionProfesor } from '@/algoritmo/factibilidad'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Cuadricula, LeyendaCuadricula, type ColorBloque } from '@/componentes/cuadricula/Cuadricula'
import { useEvaluacion } from '@/lib/evaluacion'
import { aplicarPincel, mismaDisponibilidad, resumenAviso, violacionesDelProfesor, type Pincel, type ResumenAviso } from '@/lib/pincel'
import { cn } from '@/lib/utils'
import { armarVista } from '@/lib/vista'
import type { Casilla, Profesor } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

/** Las clases del horario se ven en azul en esta pantalla (no por materia). */
const AZUL: ColorBloque = { fondo: 'hsl(214 95% 90%)', borde: 'hsl(217 91% 50%)', texto: 'hsl(222 70% 25%)' }

const PINCELES: { pincel: Pincel; nombre: string; icono: typeof Ban; muestra: string; vista: string }[] = [
  { pincel: 'ocupado', nombre: 'No disponible', icono: Ban, muestra: 'bg-red-500', vista: 'rgb(239 68 68 / 0.45)' },
  { pincel: 'prefiereNo', nombre: 'Prefiere no', icono: Clock, muestra: 'bg-amber-500', vista: 'rgb(245 158 11 / 0.5)' },
  { pincel: 'borrar', nombre: 'Borrar', icono: Eraser, muestra: 'border bg-white', vista: 'rgb(255 255 255 / 0.9)' },
]

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function Profesores() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const id = useInterfaz((e) => e.profesorEditado)
  const verProfesor = useInterfaz((e) => e.verProfesor)
  const alAbrir = useInterfaz((e) => e.profesoresAlAbrir)
  const irA = useInterfaz((e) => e.irA)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const evaluacion = useEvaluacion()
  const [pincel, setPincel] = useState<Pincel>('ocupado')

  const revisiones = useMemo(() => revisarDisponibilidadProfesores(proyecto), [proyecto])
  const profesor = proyecto.profesores.find((p) => p.id === id) ?? proyecto.profesores[0] ?? null
  const revision = revisiones.find((r) => r.profesor === profesor?.id)
  const vista = useMemo(() => armarVista(proyecto, 'profesor', profesor?.id ?? null, evaluacion.conChoque), [proyecto, profesor?.id, evaluacion.conChoque])
  const bloques = useMemo(() => vista.bloques.map((b) => ({ ...b, color: AZUL })), [vista.bloques])
  const aviso = useMemo(
    () => (profesor ? resumenAviso(violacionesDelProfesor(evaluacion.resultado, profesor.id, evaluacion.excluidas)) : []),
    [evaluacion, profesor],
  )

  if (!profesor) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Profesores</h1>
        <p className="text-sm text-muted-foreground">Este proyecto no tiene profesores. Carga el ejemplo sintético o abre un proyecto con profesores.</p>
      </div>
    )
  }

  const { configuracion } = proyecto
  const limiteHoras = configuracion.horaFin - configuracion.horaInicio
  const previo = alAbrir.find((p) => p.id === profesor.id)
  const cambiarProfesor = (cambio: (p: Profesor) => Profesor) =>
    actualizar((p) => ({ ...p, profesores: p.profesores.map((x) => (x.id === profesor.id ? cambio(x) : x)) }))
  const pintar = (casillas: Casilla[]) => cambiarProfesor((p) => ({ ...p, ...aplicarPincel(p, pincel, casillas) }))
  const ponerMaximo = (max: number | null) =>
    cambiarProfesor(({ maxHorasDia: _anterior, ...resto }) => (max === null ? resto : { ...resto, maxHorasDia: max }))
  const restablecer = () =>
    previo &&
    cambiarProfesor(({ maxHorasDia: _anterior, ...resto }) => {
      const copia = structuredClone(previo)
      return { ...resto, ocupado: copia.ocupado, prefiereNo: copia.prefiereNo, ...(copia.maxHorasDia !== undefined ? { maxHorasDia: copia.maxHorasDia } : {}) }
    })

  return (
    <div className="grid grid-cols-[13rem_minmax(0,1fr)] gap-4">
      <ListaProfesores profesores={proyecto.profesores} revisiones={revisiones} seleccionado={profesor.id} onSeleccionar={verProfesor} />

      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-xl font-semibold">Profesor {profesor.id}</h1>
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
            disabled={corriendo || !previo || mismaDisponibilidad(profesor, previo)}
            title={previo ? 'Regresa la disponibilidad y el máximo de horas a como estaban al abrir el proyecto' : 'Este profesor no estaba al abrir el proyecto'}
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
        <p className="text-xs text-muted-foreground">
          Clic o arrastre para pintar casillas; clic en un día o en una hora para la columna o la fila completa. Las clases (azul) no se editan aquí.
        </p>

        {revision && <RevisionDelProfesor revision={revision} />}
      </div>
    </div>
  )
}

function MarcaNivel({ nivel }: { nivel: RevisionProfesor['nivel'] }) {
  if (nivel === 'error') return <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Sin margen" />
  if (nivel === 'aviso') return <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-label="Poco margen" />
  return null
}

function ListaProfesores({
  profesores,
  revisiones,
  seleccionado,
  onSeleccionar,
}: {
  profesores: readonly Profesor[]
  revisiones: readonly RevisionProfesor[]
  seleccionado: string
  onSeleccionar: (id: string) => void
}) {
  const porId = new Map(revisiones.map((r) => [r.profesor, r]))
  return (
    <nav className="space-y-0.5" aria-label="Profesores">
      <div className="flex justify-between px-2 pb-1 text-xs text-muted-foreground">
        <span>Profesor</span>
        <span title="Horas asignadas / horas disponibles en la semana">asignadas / disponibles</span>
      </div>
      {profesores.map((p) => {
        const r = porId.get(p.id)
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSeleccionar(p.id)}
            title={r?.mensaje}
            className={cn(
              'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
              p.id === seleccionado ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
            )}
          >
            <span className="font-medium">{p.id}</span>
            {r && <MarcaNivel nivel={r.nivel} />}
            <span className={cn('ml-auto tabular-nums', p.id !== seleccionado && 'text-muted-foreground')}>
              {r ? `${r.horas} / ${r.casillas} h` : '—'}
            </span>
          </button>
        )
      })}
    </nav>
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
  const color = revision.nivel === 'error' ? 'text-destructive' : revision.nivel === 'aviso' ? 'text-amber-600' : 'text-emerald-600'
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
