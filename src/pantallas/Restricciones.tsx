// Pantalla Restricciones (docs/contexto.md, sección 6): la lista de restricciones (nombre, días, desde,
// hasta, tipo y a quién aplican) y la semana con las que aplican a todos. Toda restricción que se crea o
// se edita aquí aplica a todos los grupos. Las por grupos que traiga un proyecto se pueden convertir con
// "Aplicar a todos"; las por profesores, salones o semestres son de solo lectura.
//
// El formulario y la confirmación de quitar van en el panel derecho (`PanelRestricciones`). La lógica
// está en `src/lib/restricciones.ts`. Los cambios se ven en las cuadrículas y en la validación previa,
// que leen `proyecto.restricciones`.

import { useState } from 'react'
import { Ban, Plus, Trash2, TriangleAlert, Users } from 'lucide-react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Confirmacion } from '@/componentes/Confirmacion'
import { Cuadricula, LeyendaCuadricula, type SombraCuadricula } from '@/componentes/cuadricula/Cuadricula'
import { NOMBRE_DIA } from '@/lib/formato'
import {
  agregarRestriccion,
  aplicarATodos,
  borradorDe,
  borradorVacio,
  clasificar,
  datosDeBorrador,
  editarRestriccion,
  NOTA_SOLO_LECTURA,
  quitarRestriccion,
  textoAplicaA,
  validarRestriccion,
  type BorradorRestriccion,
  type DatosRestriccion,
} from '@/lib/restricciones'
import { cn } from '@/lib/utils'
import type { Configuracion, Restriccion, TipoRestriccion } from '@/modelo'
import { PANEL_RESTRICCIONES_INICIAL, useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const NOMBRE_TIPO: Record<TipoRestriccion, string> = { obligatoria: 'Obligatoria', preferente: 'Preferente' }

const textoDias = (r: Pick<Restriccion, 'dias'>) => r.dias.map((d) => NOMBRE_DIA[d]).join(', ')

const cerrarPanel = () => useInterfaz.getState().setPanelRestricciones(PANEL_RESTRICCIONES_INICIAL)

/** Abre una restricción en el panel (o el formulario vacío con null). */
export function abrirRestriccion(id: string | null) {
  useInterfaz.getState().setPanelRestricciones({ abierta: id === null ? { modo: 'agregar' } : { modo: 'editar', id }, quitando: false })
}

/** Agrega la restricción (para todos) y la deja abierta en el panel. */
export function agregarRestriccionDesdePanel(datos: DatosRestriccion) {
  let id = ''
  useProyecto.getState().actualizar((p) => {
    const r = agregarRestriccion(p, datos)
    id = r.id
    return r.proyecto
  })
  abrirRestriccion(id)
}

export function guardarRestriccionDesdePanel(id: string, datos: DatosRestriccion) {
  useProyecto.getState().actualizar((p) => editarRestriccion(p, id, datos))
}

export function quitarRestriccionDesdePanel(id: string) {
  useProyecto.getState().actualizar((p) => quitarRestriccion(p, id))
  cerrarPanel()
}

export function aplicarATodosDesdePanel(id: string) {
  useProyecto.getState().actualizar((p) => aplicarATodos(p, id))
}

export function Restricciones() {
  const proyecto = useProyecto((e) => e.proyecto)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const panel = useInterfaz((e) => e.panelRestricciones)
  const abierta = panel.abierta?.modo === 'editar' ? panel.abierta.id : null
  const { configuracion, restricciones } = proyecto
  // La semana con las que aplican a todos: obligatorias rayadas, preferentes en ámbar.
  const sombras: SombraCuadricula[] = restricciones
    .filter((r) => r.aplicaA.tipo === 'todos')
    .flatMap((r) =>
      r.dias.flatMap((dia) =>
        Array.from({ length: r.hasta - r.desde }, (_, i) => ({ dia, hora: r.desde + i, tipo: r.tipo === 'obligatoria' ? ('restriccion' as const) : ('prefiereNo' as const), titulo: r.nombre })),
      ),
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">Restricciones</h1>
        <span className="text-sm text-muted-foreground">{restricciones.length} restricciones · las nuevas aplican a todos los grupos</span>
        <Button size="sm" variant="outline" className="ml-auto" disabled={corriendo} onClick={() => abrirRestriccion(null)}>
          <Plus /> Agregar restricción
        </Button>
      </div>

      {corriendo && (
        <Alert>
          <TriangleAlert />
          <AlertTitle>El algoritmo está corriendo; la edición se reactiva al terminar.</AlertTitle>
        </Alert>
      )}

      {restricciones.length === 0 ? (
        <p className="text-sm text-muted-foreground">Este proyecto no tiene restricciones. Agrega una con Agregar restricción.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Días</TableHead>
              <TableHead className="text-right">Desde</TableHead>
              <TableHead className="text-right">Hasta</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Aplica a</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {restricciones.map((r) => {
              const clase = clasificar(r)
              return (
                <TableRow key={r.id} className={cn('cursor-pointer', abierta === r.id && 'bg-accent hover:bg-accent')} onClick={() => abrirRestriccion(r.id)}>
                  <TableCell>
                    <button type="button" className="text-left font-medium hover:underline" aria-pressed={abierta === r.id} onClick={(e) => (e.stopPropagation(), abrirRestriccion(r.id))}>
                      {r.nombre}
                    </button>
                  </TableCell>
                  <TableCell>{textoDias(r)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.desde}:00</TableCell>
                  <TableCell className="text-right tabular-nums">{r.hasta}:00</TableCell>
                  <TableCell>
                    <Badge variant={r.tipo === 'obligatoria' ? 'secondary' : 'outline'}>{NOMBRE_TIPO[r.tipo]}</Badge>
                  </TableCell>
                  <TableCell className={cn(clase !== 'editable' && 'text-amber-700')}>
                    {clase === 'editable' ? 'Todos los grupos' : `Aplica a: ${textoAplicaA(r)}`}
                    {clase === 'soloLectura' && <span className="text-muted-foreground"> (solo lectura)</span>}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      <h2 className="pt-2 text-sm font-semibold">La semana con las restricciones para todos</h2>
      <Cuadricula dias={configuracion.dias} horaInicio={configuracion.horaInicio} horaFin={configuracion.horaFin} bloques={[]} sombras={sombras} />
      <LeyendaCuadricula tipos={['restriccion', 'prefiereNo']} />
      <p className="text-xs text-muted-foreground">
        Rayado: restricción obligatoria (nadie tiene clase a esa hora). Ámbar: preferente (se puede ocupar, con penalización). Las restricciones se ven también en
        las cuadrículas de Horarios, Profesores y Salones, y cuentan en la validación previa de Ejecutar.
      </p>
    </div>
  )
}

/** Contenido del panel derecho en Restricciones: el formulario, o los datos de una por grupos o de solo lectura. */
export function PanelRestricciones() {
  const panel = useInterfaz((e) => e.panelRestricciones)
  const proyecto = useProyecto((e) => e.proyecto)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const setPanel = useInterfaz((e) => e.setPanelRestricciones)
  const { abierta } = panel
  const r = abierta?.modo === 'editar' ? proyecto.restricciones.find((x) => x.id === abierta.id) : undefined
  if (!abierta || (abierta.modo === 'editar' && !r)) {
    return <p className="pt-2 text-sm text-muted-foreground">Haz clic en una restricción para editarla, o agrega una.</p>
  }
  const clase = r ? clasificar(r) : 'editable'
  const confirmarQuitar = r && panel.quitando && (
    <Confirmacion
      titulo={`¿Quitar ${r.nombre}?`}
      confirmar={`Quitar ${r.nombre}`}
      deshabilitado={corriendo}
      onConfirmar={() => quitarRestriccionDesdePanel(r.id)}
      onCancelar={() => setPanel({ ...panel, quitando: false })}
    >
      <p>
        Deja de bloquear {textoDias(r).toLowerCase()} de {r.desde}:00 a {r.hasta}:00 para {textoAplicaA(r)}.
      </p>
    </Confirmacion>
  )
  return (
    <div className="space-y-3 pt-2">
      {corriendo && <p className="text-sm text-muted-foreground">El algoritmo está corriendo; la edición se reactiva al terminar.</p>}
      {clase === 'editable' ? (
        <fieldset disabled={corriendo} className="min-w-0">
          <FormularioRestriccion
            key={r?.id ?? 'nueva'}
            inicial={r ? borradorDe(r) : borradorVacio(proyecto.configuracion)}
            configuracion={proyecto.configuracion}
            editando={!!r}
            onGuardar={(datos) => (r ? guardarRestriccionDesdePanel(r.id, datos) : agregarRestriccionDesdePanel(datos))}
            onQuitar={() => setPanel({ ...panel, quitando: true })}
            onCancelar={cerrarPanel}
          />
        </fieldset>
      ) : (
        r && <DatosDeRestriccion restriccion={r} deshabilitado={corriendo} onQuitar={() => setPanel({ ...panel, quitando: true })} />
      )}
      {confirmarQuitar}
    </div>
  )
}

/** Una restricción por grupos (con "Aplicar a todos" y Quitar) o de solo lectura (con la nota). */
export function DatosDeRestriccion({ restriccion: r, deshabilitado, onQuitar }: { restriccion: Restriccion; deshabilitado?: boolean; onQuitar: () => void }) {
  const clase = clasificar(r)
  const fila = (etiqueta: string, valor: string) => (
    <div className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{etiqueta}</span>
      <span className="text-right">{valor}</span>
    </div>
  )
  return (
    <div className="space-y-3">
      <h3 className="font-semibold leading-tight">{r.nombre}</h3>
      <div>
        {fila('Días', textoDias(r))}
        {fila('Horas', `${r.desde}:00 a ${r.hasta}:00`)}
        {fila('Tipo', NOMBRE_TIPO[r.tipo])}
      </div>
      <p className="text-sm font-medium text-amber-700">Aplica a: {textoAplicaA(r)}</p>
      {clase === 'porGrupos' ? (
        <>
          <p className="text-xs text-muted-foreground">Las restricciones de esta pantalla aplican a todos los grupos. Esta viene del proyecto con una lista de grupos.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={deshabilitado} onClick={() => aplicarATodosDesdePanel(r.id)}>
              <Users /> Aplicar a todos
            </Button>
            <Button size="sm" variant="outline" className="text-destructive" disabled={deshabilitado} onClick={onQuitar}>
              <Trash2 /> Quitar
            </Button>
          </div>
        </>
      ) : (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Ban className="mt-0.5 size-3.5 shrink-0" />
          {NOTA_SOLO_LECTURA}
        </p>
      )}
    </div>
  )
}

/**
 * Formulario de una restricción para todos (en el panel, con los campos uno debajo de otro): nombre,
 * días activos, desde, hasta (exclusiva) y tipo.
 */
export function FormularioRestriccion({
  inicial,
  configuracion,
  editando,
  onGuardar,
  onQuitar,
  onCancelar,
}: {
  inicial: BorradorRestriccion
  configuracion: Pick<Configuracion, 'dias' | 'horaInicio' | 'horaFin'>
  editando: boolean
  onGuardar: (datos: DatosRestriccion) => void
  onQuitar: () => void
  onCancelar: () => void
}) {
  const [b, setB] = useState(inicial)
  const [intento, setIntento] = useState(false)
  const errores = validarRestriccion(b, configuracion)
  const campoHora = (campo: 'desde' | 'hasta', etiqueta: string) => (
    <div className="space-y-1">
      <Label htmlFor={`restriccion-${campo}`} className="text-xs text-muted-foreground">
        {etiqueta}
      </Label>
      <Input
        id={`restriccion-${campo}`}
        type="number"
        min={configuracion.horaInicio}
        max={configuracion.horaFin}
        step={1}
        className="h-8 w-full"
        value={b[campo]}
        aria-invalid={intento && !!errores.horas}
        onChange={(e) => setB({ ...b, [campo]: e.target.value })}
      />
    </div>
  )
  return (
    <form
      className="space-y-3"
      aria-label={editando ? 'Editar restricción' : 'Agregar restricción'}
      onSubmit={(e) => {
        e.preventDefault()
        setIntento(true)
        const datos = datosDeBorrador(b, configuracion)
        if (datos) onGuardar(datos)
      }}
    >
      <h3 className="font-semibold leading-tight">{editando ? 'Editar restricción' : 'Agregar restricción'}</h3>
      <p className="text-xs text-muted-foreground">Aplica a todos los grupos.</p>
      <div className="space-y-1">
        <Label htmlFor="restriccion-nombre" className="text-xs text-muted-foreground">
          Nombre
        </Label>
        <Input id="restriccion-nombre" className="h-8 w-full" value={b.nombre} aria-invalid={intento && !!errores.nombre} onChange={(e) => setB({ ...b, nombre: e.target.value })} />
      </div>
      <fieldset className="space-y-1">
        <legend className="text-xs text-muted-foreground">Días</legend>
        {configuracion.dias.map((d) => (
          <label key={d} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={b.dias.includes(d)}
              onChange={(e) => setB({ ...b, dias: e.target.checked ? [...b.dias, d] : b.dias.filter((x) => x !== d) })}
            />
            {NOMBRE_DIA[d]}
          </label>
        ))}
      </fieldset>
      {campoHora('desde', 'Desde (hora de inicio)')}
      {campoHora('hasta', 'Hasta (hora en que termina)')}
      <div className="space-y-1">
        <Label htmlFor="restriccion-tipo" className="text-xs text-muted-foreground">
          Tipo
        </Label>
        <select
          id="restriccion-tipo"
          className="h-8 w-full rounded-md border bg-background px-2 text-sm"
          value={b.tipo}
          onChange={(e) => setB({ ...b, tipo: e.target.value as TipoRestriccion })}
        >
          <option value="obligatoria">Obligatoria (nadie tiene clase)</option>
          <option value="preferente">Preferente (se puede ocupar, con penalización)</option>
        </select>
      </div>
      {intento && Object.keys(errores).length > 0 && <p className="text-xs text-destructive">{Object.values(errores).join(' ')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          {editando ? 'Guardar' : 'Agregar'}
        </Button>
        {editando ? (
          <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={onQuitar}>
            <Trash2 /> Quitar
          </Button>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={onCancelar}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}
