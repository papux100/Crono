// Acomodar clases a mano en Horarios (docs/contexto.md, sección 6): las acciones (colocar, mover,
// regresar y cambiar salón), el panel de bloques por asignar, el recuadro de Detalles para la clase
// seleccionada y la barra que dice qué se está colocando. La lógica vive en `src/lib/colocar.ts`.
//
// Todo pasa por `actualizar()` (marca "(modificado)") y no hace nada mientras corre el algoritmo. Las
// acciones se exportan para que el humo simule los clics.

import { useMemo } from 'react'
import { Move, TriangleAlert, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Ayuda } from '@/componentes/Ayuda'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  aplicarMovimiento,
  bloquesPorAsignar,
  cabeEnHorario,
  cambiarSalonClase,
  delaVista,
  duracionDe,
  regresarClase,
  salonesParaClase,
  type BloquePorAsignar,
  type Movimiento,
} from '@/lib/colocar'
import { nombreClase } from '@/lib/formato'
import { nombreProfesor } from '@/lib/profesores'
import { cn } from '@/lib/utils'
import type { Clase, Dia, Proyecto } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { usePreferencias } from '@/store/preferencias'
import { useProyecto } from '@/store/proyecto'

const corriendoAhora = () => {
  const estado = useInterfaz.getState().corrida.estado
  return estado === 'corriendo' || estado === 'cancelando'
}

/** En la vista por salón, el salón de la vista; en las otras, ninguno (se elige solo). */
const salonDeVista = () => {
  const v = useInterfaz.getState().vista
  return v.tipo === 'salon' ? (v.id ?? undefined) : undefined
}

/**
 * Clic o soltar en una casilla. Con algo por colocar o arrastrándose, lo coloca o lo mueve ahí (si
 * cabe en el horario): queda fijo y seleccionado, y el aviso del salón, si hay, sale arriba de la
 * cuadrícula. Sin nada, quita la selección y el panel muestra los bloques por asignar.
 */
export function acomodarEn(dia: Dia, hora: number) {
  const ui = useInterfaz.getState()
  const mov = ui.arrastre ?? ui.colocando
  if (!mov) {
    ui.seleccionarClase(null)
    return
  }
  ui.setArrastre(null)
  if (corriendoAhora()) return
  const proyecto = useProyecto.getState().proyecto
  const duracion = duracionDe(proyecto, mov)
  if (duracion === null || !cabeEnHorario(proyecto.configuracion, hora, duracion)) return
  const resultado = aplicarMovimiento(proyecto, mov, dia, hora, salonDeVista(), usePreferencias.getState().fijarAMano)
  ui.setColocando(null)
  if (!resultado?.clase) {
    ui.setAvisoColocar(resultado?.aviso ?? null)
    return
  }
  useProyecto.getState().actualizar(() => resultado.proyecto)
  ui.setAvisoColocar(resultado.aviso)
  // Queda seleccionada sin abrir el cajón del panel en pantallas chicas: se sigue viendo la cuadrícula.
  useInterfaz.setState({ claseSeleccionada: resultado.clase.id, pestana: 'detalles' })
}

/** Marca (o desmarca, si ya lo estaba) un bloque o una clase para colocarlo con el siguiente clic. */
export function marcarParaColocar(mov: Movimiento | null) {
  const ui = useInterfaz.getState()
  if (corriendoAhora()) return
  const igual = mov && ui.colocando && JSON.stringify(mov) === JSON.stringify(ui.colocando)
  ui.setColocando(igual ? null : mov)
  ui.setAvisoColocar(null)
}

/** "Quitar del horario" o soltar una clase en el panel: vuelve a por asignar. */
export function regresarAlPanel(id: string) {
  if (corriendoAhora()) return
  const ui = useInterfaz.getState()
  useProyecto.getState().actualizar((p) => regresarClase(p, id))
  if (ui.claseSeleccionada === id) ui.seleccionarClase(null)
  if (ui.colocando?.tipo === 'clase' && ui.colocando.id === id) ui.setColocando(null)
  ui.setArrastre(null)
  ui.setAvisoColocar(null)
}

/** Cambia el salón desde Detalles; la clase queda fija si la preferencia "Fijar lo que acomodo a mano" está activada. */
export function cambiarSalonDesdeDetalles(id: string, salon: string) {
  if (corriendoAhora()) return
  useProyecto.getState().actualizar((p) => cambiarSalonClase(p, id, salon, usePreferencias.getState().fijarAMano))
  useInterfaz.getState().setAvisoColocar(null)
}

/** Empieza a arrastrarse algo. Se guarda en el siguiente turno: cambiar el DOM en `dragstart` puede cancelar el arrastre. */
function empezarArrastre(mov: Movimiento) {
  setTimeout(() => useInterfaz.getState().setArrastre(mov), 0)
}

function terminarArrastre() {
  setTimeout(() => useInterfaz.getState().setArrastre(null), 0)
}

export const arrastrarClase = (id: string) => empezarArrastre({ tipo: 'clase', id })
export { terminarArrastre }

const nombreMateria = (proyecto: Proyecto, id: string) => proyecto.materias.find((m) => m.id === id)?.nombre ?? id

function nombreDe(proyecto: Proyecto, x: Pick<Clase, 'grupo' | 'materia' | 'componente' | 'subgrupo'>) {
  return nombreClase(x.grupo, nombreMateria(proyecto, x.materia), x.componente, x.subgrupo)
}

/** Nombre y duración de lo que se coloca, o null si ya no existe. */
export function descripcionMovimiento(proyecto: Proyecto, mov: Movimiento): string | null {
  if (mov.tipo === 'clase') {
    const c = proyecto.horario.find((x) => x.id === mov.id)
    return c ? `${nombreDe(proyecto, c)} (${c.duracion} h)` : null
  }
  const b = bloquesPorAsignar(proyecto).find((x) => x.clave === mov.clave)
  return b ? `${nombreDe(proyecto, b)} (${b.duracion} h)` : null
}

const textoBloques = (n: number, horas: number) => (n === 1 ? `1 bloque por asignar (${horas} h)` : `${n} bloques por asignar (${horas} h)`)

/** Acepta que le suelten una clase del horario (la regresa a por asignar). */
function useZonaRegresar() {
  const arrastre = useInterfaz((e) => e.arrastre)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const activa = !corriendo && arrastre?.tipo === 'clase'
  return {
    activa,
    props: activa
      ? {
          onDragOver: (e: React.DragEvent) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'move'
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault()
            regresarAlPanel(arrastre.id)
          },
        }
      : {},
  }
}

/** Envoltura del panel Detalles en Horarios: soltar ahí una clase la regresa a por asignar. */
export function ZonaRegresar({ children }: { children: React.ReactNode }) {
  const zona = useZonaRegresar()
  return (
    <div {...zona.props} className={cn('min-h-[50vh] rounded-md', zona.activa && 'outline-2 outline-dashed outline-offset-2 outline-primary/60')}>
      {zona.activa && <p className="pt-2 text-sm font-medium text-primary">Suelta aquí para regresarla a por asignar.</p>}
      {children}
    </div>
  )
}

/**
 * Panel derecho de Horarios sin clase seleccionada: los bloques por asignar de lo que se ve (el grupo,
 * el profesor o, en la vista por salón, todos), con su conteo y "Ver todos". Se arrastran a una
 * casilla, o con clic se marcan para colocarlos con el siguiente clic en la cuadrícula.
 */
export function PorAsignar() {
  const fijarAMano = usePreferencias((e) => e.fijarAMano)
  const proyecto = useProyecto((e) => e.proyecto)
  const vista = useInterfaz((e) => e.vista)
  const todos = useInterfaz((e) => e.porAsignarTodos)
  const setTodos = useInterfaz((e) => e.setPorAsignarTodos)
  const colocando = useInterfaz((e) => e.colocando)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const bloques = useMemo(() => bloquesPorAsignar(proyecto), [proyecto])
  const visibles = delaVista(bloques, vista, todos)
  const horas = visibles.reduce((s, b) => s + b.duracion, 0)
  const de = vista.tipo === 'salon' || todos ? 'de todo el horario' : vista.tipo === 'grupo' ? `del grupo ${vista.id ?? ''}` : `de ${vista.id ? nombreProfesor(proyecto.profesores, vista.id) : ''}`

  return (
    <div className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Por asignar</h3>
        <button
          type="button"
          role="switch"
          aria-checked={todos}
          disabled={vista.tipo === 'salon'}
          onClick={() => setTodos(!todos)}
          className="flex items-center gap-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={cn('relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors', todos || vista.tipo === 'salon' ? 'bg-primary' : 'bg-input')}>
            <span
              className={cn(
                'absolute top-0.5 size-4 rounded-full bg-background shadow transition-transform',
                todos || vista.tipo === 'salon' ? 'translate-x-4' : 'translate-x-0.5',
              )}
            />
          </span>
          Ver todos
        </button>
      </div>
      <p className="flex items-start gap-1.5 text-sm">
        <span>
          {visibles.length === 0 ? 'No hay bloques por asignar' : textoBloques(visibles.length, horas)} <span className="text-muted-foreground">{de}</span>.
        </span>
        <Ayuda
          className="mt-0.5"
          texto={`Arrastra un bloque a una casilla, o haz clic en él y luego en la casilla. ${fijarAMano ? 'Queda fijo' : 'Queda no fijo'}, con su profesor y el mejor salón libre. Suelta aquí una clase del horario para regresarla.`}
        />
      </p>
      {corriendo && <p className="text-xs text-muted-foreground">Mientras corre el algoritmo no se acomodan clases.</p>}
      <ul className="space-y-1.5">
        {visibles.map((b) => (
          <BloquePanel
            key={b.clave}
            proyecto={proyecto}
            bloque={b}
            marcado={colocando?.tipo === 'bloque' && colocando.clave === b.clave}
            deshabilitado={corriendo}
          />
        ))}
      </ul>
    </div>
  )
}

function BloquePanel({ proyecto, bloque, marcado, deshabilitado }: { proyecto: Proyecto; bloque: BloquePorAsignar; marcado: boolean; deshabilitado: boolean }) {
  const mov: Movimiento = { tipo: 'bloque', clave: bloque.clave }
  return (
    <li>
      <button
        type="button"
        disabled={deshabilitado}
        draggable={!deshabilitado || undefined}
        aria-pressed={marcado}
        data-bloque={bloque.clave}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', bloque.clave)
          e.dataTransfer.effectAllowed = 'move'
          empezarArrastre(mov)
        }}
        onDragEnd={terminarArrastre}
        onClick={() => marcarParaColocar(mov)}
        className={cn(
          'w-full rounded-md border px-2.5 py-1.5 text-left text-sm transition-colors enabled:cursor-grab enabled:hover:bg-accent disabled:opacity-50',
          marcado && 'border-primary bg-primary/10 ring-1 ring-primary',
        )}
      >
        <span className="block font-medium leading-tight">{nombreDe(proyecto, bloque)}</span>
        <span className="text-xs text-muted-foreground">
          {bloque.duracion} h · {bloque.profesor ? nombreProfesor(proyecto.profesores, bloque.profesor) : 'sin profesor'}
        </span>
      </button>
    </li>
  )
}

/** Recuadro de Detalles en Horarios: salón, Mover y Quitar del horario. */
export function AcomodarClase({ clase }: { clase: Clase }) {
  const fijarAMano = usePreferencias((e) => e.fijarAMano)
  const proyecto = useProyecto((e) => e.proyecto)
  const colocando = useInterfaz((e) => e.colocando)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const opciones = salonesParaClase(proyecto, clase)
  const moviendo = colocando?.tipo === 'clase' && colocando.id === clase.id
  return (
    <div className="space-y-2 rounded-md border p-2.5 text-sm">
      <label className="block space-y-1">
        <span className="text-xs text-muted-foreground">Salón</span>
        <Select value={clase.salon} onValueChange={(s) => cambiarSalonDesdeDetalles(clase.id, s)} disabled={corriendo}>
          <SelectTrigger className="w-full" aria-label="Salón de la clase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {opciones.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.id}
                {!o.cumple ? ' (no cumple)' : !o.libre ? ' (ocupado)' : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-2 gap-2">
          <Button size="sm" variant={moviendo ? 'default' : 'outline'} disabled={corriendo} onClick={() => marcarParaColocar({ tipo: 'clase', id: clase.id })}>
            {moviendo ? <X /> : <Move />} {moviendo ? 'Cancelar' : 'Mover'}
          </Button>
          <Button size="sm" variant="outline" disabled={corriendo} onClick={() => regresarAlPanel(clase.id)}>
            <Undo2 /> Quitar del horario
          </Button>
        </div>
        <Ayuda texto="También puedes arrastrarla a otra casilla, o al panel para regresarla a por asignar." />
      </div>
      {moviendo && (
        <p className="text-xs text-muted-foreground">{`Haz clic en una casilla de la cuadrícula para moverla. ${fijarAMano ? 'Queda fija.' : 'No cambia si es fija.'}`}</p>
      )}
    </div>
  )
}

/** Arriba de la cuadrícula: qué se está colocando (con Cancelar) y el aviso del salón de la última colocada. */
export function BarraAcomodo() {
  const fijarAMano = usePreferencias((e) => e.fijarAMano)
  const proyecto = useProyecto((e) => e.proyecto)
  const colocando = useInterfaz((e) => e.colocando)
  const aviso = useInterfaz((e) => e.avisoColocar)
  const setAviso = useInterfaz((e) => e.setAvisoColocar)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const texto = colocando && !corriendo ? descripcionMovimiento(proyecto, colocando) : null
  if (!texto && !aviso) return null
  return (
    <div className="space-y-2">
      {texto && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/50 bg-primary/5 p-2.5 text-sm" role="status">
          <span className="flex-1">
            {`${colocando!.tipo === 'clase' ? 'Moviendo' : 'Colocando'} ${texto}: haz clic en una casilla verde (sin violaciones duras nuevas) o roja (las crea). ${
              fijarAMano ? 'Queda fija.' : colocando!.tipo === 'clase' ? 'No cambia si es fija.' : 'Queda no fija.'
            }`}
          </span>
          <Button size="sm" variant="outline" onClick={() => marcarParaColocar(null)}>
            <X /> Cancelar
          </Button>
        </div>
      )}
      {aviso && (
        <div className="flex flex-wrap items-start gap-2 text-sm text-amber-700 dark:text-amber-400" role="status">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{aviso} Puedes cambiar el salón en Detalles.</span>
          <Button size="sm" variant="outline" className="h-6 text-foreground" onClick={() => setAviso(null)}>
            Entendido
          </Button>
        </div>
      )}
    </div>
  )
}
