// Pantalla Mapa curricular (docs/contexto.md, sección 6): una columna por semestre con una tarjeta por
// materia (horas HC, HL y HT, cómputo, proyector) y las optativas aparte. Los cambios se propagan a los
// grupos existentes con una confirmación previa que dice qué pasa (`src/lib/materias.ts`).
//
// El formulario de la materia va en el panel derecho (`PanelMapa`): clic en una tarjeta la abre para
// editarla (nombre, semestre, horas, cómputo, proyector, optativa) o quitarla, y "Agregar materia" abre
// el formulario vacío. La lógica del panel (borrador, aviso de cambios sin guardar, confirmación) está en
// `src/lib/panel-mapa.ts`.
//
// En el centro quedan las columnas: arrastrar una tarjeta a otra columna la mueve de semestre (con la
// confirmación en el panel), y arrastrar el encabezado de una columna, sus flechas, "Quitar semestre" y
// "Agregar semestre" cambian los semestres, con la confirmación en el centro. Arrastre nativo de HTML5.

import { useState } from 'react'
import { BookPlus, ChevronLeft, ChevronRight, Columns3, Cpu, GripVertical, Projector, Trash2, TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AvisoSubgrupos } from '@/componentes/AvisoSubgrupos'
import { Ayuda } from '@/componentes/Ayuda'
import { Confirmacion } from '@/componentes/Confirmacion'
import {
  columnasVacias,
  efectoVacio,
  idDeMateria,
  puedeQuitarSemestre,
  quitarSemestre,
  reordenarColumnas,
  semestresDelMapa,
  siguienteSemestre,
  SEMESTRE_MAX,
  SEMESTRE_MIN,
  textoEfecto,
  textoEfectoPorGrupo,
  validarMateria,
} from '@/lib/materias'
import {
  cambiarBorrador,
  cancelarAviso,
  cancelarConfirmacion,
  confirmar,
  descartar,
  guardar,
  guardarYSeguir,
  hayCambiosSinGuardar,
  lineasOperacion,
  nombreAbierta,
  pedir,
  pedirQuitar,
  PANEL_MAPA_INICIAL,
  recargar,
  tituloOperacion,
  type BorradorMateria,
  type EstadoPanelMapa,
  type IntencionMapa,
} from '@/lib/panel-mapa'
import { cn } from '@/lib/utils'
import type { Materia, Proyecto } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const ordinal = (n: number) => `${n}.º semestre`
const SEMESTRES = Array.from({ length: SEMESTRE_MAX - SEMESTRE_MIN + 1 }, (_, i) => SEMESTRE_MIN + i)

/** Cambio de columnas que espera confirmación (en el centro): qué dice y cómo se aplica sobre el proyecto vigente. */
interface Pendiente {
  titulo: string
  confirmar: string
  lineas: string[]
  aplicar: (p: Proyecto) => Proyecto
  /** Después de aplicar (p. ej. actualizar las columnas vacías). */
  despues?: () => void
}

/** Tipos de dato del arrastre nativo. */
const ARRASTRE_MATERIA = 'application/x-crono-materia'
const ARRASTRE_COLUMNA = 'application/x-crono-columna'

/**
 * Aplica una acción del panel (`src/lib/panel-mapa.ts`): guarda el panel en `useInterfaz` y, si cambió,
 * el proyecto en `useProyecto` (así se respalda y marca "(modificado)" como cualquier cambio).
 */
export function accionPanelMapa(accion: (panel: EstadoPanelMapa, proyecto: Proyecto) => { panel: EstadoPanelMapa; proyecto: Proyecto }) {
  const ui = useInterfaz.getState()
  const antes = useProyecto.getState().proyecto
  const r = accion(ui.panelMapa, antes)
  if (r.proyecto !== antes) useProyecto.getState().actualizar(() => r.proyecto)
  ui.setPanelMapa(r.panel)
}

/** Clic en una tarjeta, "Agregar materia" o soltar una tarjeta en otra columna. */
export const pedirEnPanelMapa = (intencion: IntencionMapa) => accionPanelMapa((panel, proyecto) => pedir(panel, proyecto, intencion))

export function MapaCurricular() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const panel = useInterfaz((e) => e.panelMapa)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const vacios = useInterfaz((e) => e.semestresVacios)
  const setVacios = useInterfaz((e) => e.setSemestresVacios)
  const columnas = semestresDelMapa(proyecto, vacios)
  const siguiente = siguienteSemestre(columnas)
  const abierta = panel.abierta?.modo === 'editar' ? panel.abierta.id : null
  /** Línea extra de las confirmaciones de columnas: los cambios sin guardar del panel se pierden al recargarlo. */
  const descarta = hayCambiosSinGuardar(panel, proyecto) && abierta ? [`Se descartan los cambios sin guardar de ${nombreAbierta(panel, proyecto)}.`] : []
  const aplicar = (pend: Pick<Pendiente, 'aplicar' | 'despues'>) => {
    actualizar(pend.aplicar)
    pend.despues?.()
    const ui = useInterfaz.getState()
    ui.setPanelMapa(recargar(ui.panelMapa, useProyecto.getState().proyecto))
    setPendiente(null)
  }

  const recordarVacias = () => setVacios(columnasVacias(useProyecto.getState().proyecto, columnas))
  const agregarSemestre = () => siguiente !== null && setVacios([...vacios, siguiente])
  const quitarColumna = (s: number) => {
    const r = quitarSemestre(proyecto, s)
    const lineas = r.materias.length
      ? [
          `Se borra${r.materias.length === 1 ? '' : 'n'} ${r.materias.length === 1 ? '1 materia' : `${r.materias.length} materias`}: ${r.materias.map((m) => m.nombre).join(', ')}.`,
          ...(efectoVacio(r.efecto) ? [] : textoEfecto(r.efecto, proyecto)),
        ]
      : ['No tiene materias.']
    setPendiente({
      titulo: `¿Quitar el ${ordinal(s)}?`,
      confirmar: 'Quitar semestre',
      lineas: [...lineas, ...descarta],
      aplicar: (p) => quitarSemestre(p, s).proyecto,
      despues: () => setVacios(useInterfaz.getState().semestresVacios.filter((x) => x !== s)),
    })
  }
  const reordenar = (desde: number, hasta: number) => {
    if (desde === hasta || hasta < 0 || hasta >= columnas.length) return
    const r = reordenarColumnas(proyecto, columnas, desde, hasta)
    const cambian = [...r.nuevoSemestre].filter(([a, b]) => a !== b).map(([a, b]) => `${a}.º → ${b}.º`)
    setPendiente({
      titulo: `¿Mover la columna de ${ordinal(columnas[desde])} al lugar del ${columnas[hasta]}.º?`,
      confirmar: 'Mover columna',
      lineas: [
        `Las materias cambian de semestre: ${cambian.join(', ')}. Los grupos conservan su clave y su semestre, y las restricciones por semestre, su número.`,
        ...textoEfectoPorGrupo(r.efecto, proyecto),
        ...descarta,
      ],
      aplicar: (p) => reordenarColumnas(p, columnas, desde, hasta).proyecto,
      despues: recordarVacias,
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 flex items-center gap-1.5 text-xl font-semibold">
          Mapa curricular
          <Ayuda texto="Clic en una tarjeta para editarla en el panel de la derecha. Para cambiar su semestre, elige otro en el panel o arrastra la tarjeta a otra columna. Arrastra el encabezado de una columna, o usa sus flechas, para reordenarlas (la posición es el número de semestre)." />
        </h1>
        <span className="text-sm text-muted-foreground">
          {proyecto.materias.length} materias · {columnas.length} semestres
        </span>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={corriendo || siguiente === null}
          title={siguiente === null ? `Hasta ${SEMESTRE_MAX}.º semestre: la clave del grupo tiene un solo dígito` : `Agrega el ${ordinal(siguiente)}, vacío`}
          onClick={agregarSemestre}
        >
          <Columns3 /> Agregar semestre
        </Button>
        <Button size="sm" variant="outline" disabled={corriendo} onClick={() => pedirEnPanelMapa({ tipo: 'agregar', semestre: columnas[0] ?? SEMESTRE_MIN })}>
          <BookPlus /> Agregar materia
        </Button>
      </div>

      {corriendo && (
        <Alert>
          <TriangleAlert />
          <AlertTitle>El algoritmo está corriendo; la edición se reactiva al terminar.</AlertTitle>
        </Alert>
      )}

      <AvisoSubgrupos />

      {pendiente && !corriendo && (
        <ConfirmarCambioMapa
          titulo={pendiente.titulo}
          confirmar={pendiente.confirmar}
          lineas={pendiente.lineas}
          onConfirmar={() => aplicar(pendiente)}
          onCancelar={() => setPendiente(null)}
        />
      )}

      {columnas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No hay materias. Agrega la primera con Agregar materia (su semestre será la primera columna) o agrega un semestre vacío.
        </p>
      ) : (
        <>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {columnas.map((s, i) => (
              <ColumnaSemestre
                key={s}
                semestre={s}
                indice={i}
                total={columnas.length}
                proyecto={proyecto}
                abierta={abierta}
                deshabilitado={corriendo}
                onAgregar={() => pedirEnPanelMapa({ tipo: 'agregar', semestre: s })}
                onAbrir={(m) => pedirEnPanelMapa({ tipo: 'editar', id: m.id })}
                onMoverColumna={(hasta) => reordenar(i, hasta)}
                onQuitarSemestre={() => quitarColumna(s)}
                onSoltarMateria={(id) => {
                  const m = proyecto.materias.find((x) => x.id === id)
                  if (m && m.semestre !== s) pedirEnPanelMapa({ tipo: 'mover', id, semestre: s })
                }}
                onSoltarColumna={(desde) => reordenar(desde, i)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function ColumnaSemestre({
  semestre,
  indice,
  total,
  proyecto,
  abierta,
  deshabilitado,
  onAgregar,
  onAbrir,
  onMoverColumna,
  onQuitarSemestre,
  onSoltarMateria,
  onSoltarColumna,
}: {
  semestre: number
  indice: number
  total: number
  proyecto: Proyecto
  /** Id de la materia abierta en el panel. */
  abierta: string | null
  deshabilitado: boolean
  onAgregar: () => void
  onAbrir: (m: Materia) => void
  /** Mover la columna a la posición `hasta`. */
  onMoverColumna: (hasta: number) => void
  onQuitarSemestre: () => void
  onSoltarMateria: (id: string) => void
  onSoltarColumna: (desde: number) => void
}) {
  const [encima, setEncima] = useState(false)
  const puedeQuitar = puedeQuitarSemestre(proyecto, semestre)
  const materias = proyecto.materias.filter((m) => m.semestre === semestre)
  const obligatorias = materias.filter((m) => !m.optativa)
  const optativas = materias.filter((m) => m.optativa)
  const grupos = proyecto.grupos.filter((g) => g.semestre === semestre).map((g) => g.id)
  const tarjeta = (m: Materia) => (
    <TarjetaMateria
      key={m.id}
      materia={m}
      grupos={proyecto.grupos.filter((g) => g.materias.includes(m.id)).map((g) => g.id)}
      seleccionada={abierta === m.id}
      deshabilitado={deshabilitado}
      onAbrir={() => onAbrir(m)}
    />
  )
  const acepta = (e: React.DragEvent) => !deshabilitado && (e.dataTransfer.types.includes(ARRASTRE_MATERIA) || e.dataTransfer.types.includes(ARRASTRE_COLUMNA))
  return (
    <section
      className={cn('w-64 shrink-0 space-y-2 rounded-md border bg-muted/20 p-2', encima && 'border-primary bg-primary/5')}
      aria-label={ordinal(semestre)}
      onDragOver={(e) => {
        if (!acepta(e)) return
        e.preventDefault()
        setEncima(true)
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        setEncima(false)
        if (!acepta(e)) return
        e.preventDefault()
        const materia = e.dataTransfer.getData(ARRASTRE_MATERIA)
        const columna = e.dataTransfer.getData(ARRASTRE_COLUMNA)
        if (materia) onSoltarMateria(materia)
        else if (columna !== '') onSoltarColumna(Number(columna))
      }}
    >
      <div
        className={cn('flex items-start gap-1', !deshabilitado && 'cursor-grab')}
        draggable={!deshabilitado}
        onDragStart={(e) => {
          e.dataTransfer.setData(ARRASTRE_COLUMNA, String(indice))
          e.dataTransfer.effectAllowed = 'move'
        }}
        title={deshabilitado ? undefined : 'Arrastra para reordenar las columnas'}
      >
        <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">{ordinal(semestre)}</h2>
          <p className="truncate text-xs text-muted-foreground">{grupos.length ? `Grupos: ${grupos.join(', ')}` : 'Sin grupos'}</p>
        </div>
        <Button size="icon" variant="ghost" className="size-7" aria-label={`Agregar materia en ${ordinal(semestre)}`} disabled={deshabilitado} onClick={onAgregar}>
          <BookPlus />
        </Button>
      </div>
      <div className="flex items-center gap-0.5">
        <Button
          size="icon"
          variant="ghost"
          className="size-6"
          aria-label={`Mover columna a la izquierda (${ordinal(semestre)})`}
          disabled={deshabilitado || indice === 0}
          onClick={() => onMoverColumna(indice - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-6"
          aria-label={`Mover columna a la derecha (${ordinal(semestre)})`}
          disabled={deshabilitado || indice === total - 1}
          onClick={() => onMoverColumna(indice + 1)}
        >
          <ChevronRight />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-6 px-1.5 text-xs"
          aria-label={`Quitar ${ordinal(semestre)}`}
          disabled={deshabilitado || !puedeQuitar}
          title={puedeQuitar ? undefined : 'Tiene grupos: quítalos antes en Grupos y asignaciones'}
          onClick={onQuitarSemestre}
        >
          <Trash2 /> Quitar semestre
        </Button>
      </div>
      {obligatorias.map(tarjeta)}
      {obligatorias.length === 0 && <p className="px-1 text-xs text-muted-foreground">Sin materias obligatorias.</p>}
      {optativas.length > 0 && (
        <>
          <div className="px-1 pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Optativas</div>
          {optativas.map(tarjeta)}
        </>
      )}
    </section>
  )
}

/** Tarjeta de una materia: clic (o Enter) la abre en el panel; se arrastra a otra columna para moverla. */
function TarjetaMateria({
  materia: m,
  grupos,
  seleccionada,
  deshabilitado,
  onAbrir,
}: {
  materia: Materia
  grupos: string[]
  seleccionada: boolean
  deshabilitado: boolean
  onAbrir: () => void
}) {
  return (
    <article
      role="button"
      tabIndex={deshabilitado ? -1 : 0}
      aria-pressed={seleccionada}
      aria-disabled={deshabilitado || undefined}
      className={cn(
        'space-y-1 rounded-md border bg-background p-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
        m.optativa && 'border-dashed',
        !deshabilitado && 'cursor-pointer hover:border-primary/60',
        seleccionada && 'border-primary ring-2 ring-primary/40',
      )}
      aria-label={m.nombre}
      draggable={!deshabilitado}
      onClick={() => !deshabilitado && onAbrir()}
      onKeyDown={(e) => {
        if (deshabilitado || (e.key !== 'Enter' && e.key !== ' ')) return
        e.preventDefault()
        onAbrir()
      }}
      onDragStart={(e) => {
        e.stopPropagation()
        e.dataTransfer.setData(ARRASTRE_MATERIA, m.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <div className="leading-tight font-medium">{m.nombre}</div>
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <span className="tabular-nums">{`HC ${m.hc} · HL ${m.hl} · HT ${m.ht}`}</span>
        {m.requiereComputo && m.hl > 0 && <Cpu className="size-3.5 text-muted-foreground" aria-label="Laboratorio en sala de cómputo" />}
        {m.requiereProyector && <Projector className="size-3.5 text-muted-foreground" aria-label="Requiere proyector" />}
        {m.optativa && <Badge variant="outline">optativa</Badge>}
      </div>
      <p className="truncate text-xs text-muted-foreground">{grupos.length ? `En ${grupos.join(', ')}` : 'En ningún grupo'}</p>
    </article>
  )
}

/**
 * Contenido del panel derecho en Mapa curricular: el aviso de cambios sin guardar, el formulario de la
 * materia abierta y, debajo, la confirmación con lo que pasará en los grupos.
 */
export function PanelMapa() {
  const panel = useInterfaz((e) => e.panelMapa)
  const proyecto = useProyecto((e) => e.proyecto)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const { abierta, borrador } = panel
  if (!abierta || !borrador) {
    return <p className="pt-2 text-sm text-muted-foreground">Haz clic en una tarjeta para editarla, o agrega una materia.</p>
  }
  const editando = abierta.modo === 'editar' ? abierta.id : undefined
  const titulo = panel.confirmacion ? tituloOperacion(panel.confirmacion, proyecto) : null
  return (
    <div className="space-y-3 pt-2">
      {corriendo && <p className="text-sm text-muted-foreground">El algoritmo está corriendo; la edición se reactiva al terminar.</p>}
      {panel.aviso && (
        <AvisoCambiosSinGuardar
          nombre={nombreAbierta(panel, proyecto)}
          deshabilitado={corriendo}
          onGuardar={() => accionPanelMapa(guardarYSeguir)}
          onDescartar={() => accionPanelMapa(descartar)}
          onCancelar={() => accionPanelMapa((p, proy) => ({ panel: cancelarAviso(p), proyecto: proy }))}
        />
      )}
      <fieldset disabled={corriendo} className="min-w-0">
        <FormularioMateria
          borrador={borrador}
          id={editando}
          existentes={proyecto.materias.map((m) => m.id)}
          intento={panel.intento}
          onCambiar={(b) => accionPanelMapa((p, proy) => ({ panel: cambiarBorrador(p, b), proyecto: proy }))}
          onGuardar={() => accionPanelMapa(guardar)}
          onQuitar={() => accionPanelMapa(pedirQuitar)}
          onCancelar={() => accionPanelMapa((_, proy) => ({ panel: PANEL_MAPA_INICIAL, proyecto: proy }))}
        />
      </fieldset>
      {panel.confirmacion && titulo && (
        <ConfirmarCambioMapa
          titulo={titulo.titulo}
          confirmar={titulo.confirmar}
          lineas={lineasOperacion(panel.confirmacion, proyecto)}
          deshabilitado={corriendo}
          onConfirmar={() => accionPanelMapa(confirmar)}
          onCancelar={() => accionPanelMapa((p, proy) => ({ panel: cancelarConfirmacion(p), proyecto: proy }))}
        />
      )}
    </div>
  )
}

/** Aviso antes de abrir otra tarjeta (o el formulario vacío) con cambios sin guardar en el formulario. */
export function AvisoCambiosSinGuardar({
  nombre,
  deshabilitado,
  onGuardar,
  onDescartar,
  onCancelar,
}: {
  nombre: string
  deshabilitado?: boolean
  onGuardar: () => void
  onDescartar: () => void
  onCancelar: () => void
}) {
  return (
    <Alert role="alertdialog" aria-label="Cambios sin guardar">
      <TriangleAlert />
      <AlertTitle>Hay cambios sin guardar en {nombre}.</AlertTitle>
      <AlertDescription className="space-y-2 text-foreground">
        <p>Guárdalos o descártalos antes de abrir otra materia.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={deshabilitado} onClick={onGuardar}>
            Guardar
          </Button>
          <Button size="sm" variant="outline" disabled={deshabilitado} onClick={onDescartar}>
            Descartar
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}

/** Confirmación de un cambio del mapa: lo que pasará en los grupos, en frases. */
export function ConfirmarCambioMapa({
  titulo,
  confirmar,
  lineas,
  deshabilitado,
  onConfirmar,
  onCancelar,
}: {
  titulo: string
  confirmar: string
  lineas: readonly string[]
  deshabilitado?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}) {
  return (
    <Confirmacion titulo={titulo} confirmar={confirmar} deshabilitado={deshabilitado} onConfirmar={onConfirmar} onCancelar={onCancelar}>
      <ul className="list-disc space-y-0.5 pl-4">
        {lineas.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </Confirmacion>
  )
}

/**
 * Formulario de la materia (en el panel, con los campos uno debajo de otro): nombre, semestre (cambiarlo
 * es mover la materia), horas, cómputo, proyector y optativa. Es controlado: lo que dice es el borrador
 * del panel. Al agregar muestra el id que se generará del nombre; al editar, el id fijo.
 */
export function FormularioMateria({
  borrador,
  id,
  existentes,
  intento,
  onCambiar,
  onGuardar,
  onQuitar,
  onCancelar,
}: {
  borrador: BorradorMateria
  /** Id de la materia que se edita; sin él, se agrega una nueva. */
  id?: string
  existentes: readonly string[]
  /** Se intentó guardar: se muestran los errores. */
  intento: boolean
  onCambiar: (borrador: BorradorMateria) => void
  onGuardar: () => void
  /** "Quitar materia" (solo al editar). */
  onQuitar: () => void
  /** Cancelar (solo al agregar). */
  onCancelar: () => void
}) {
  const errores = validarMateria(borrador)
  const valido = Object.keys(errores).length === 0
  const idMostrado = id ?? idDeMateria(borrador.nombre, existentes)
  const cambiar = (cambio: Partial<BorradorMateria>) => onCambiar({ ...borrador, ...cambio })
  const horas = (campo: 'hc' | 'hl' | 'ht', etiqueta: string) => (
    <div className="space-y-1">
      <Label htmlFor={`materia-${campo}`} className="text-xs text-muted-foreground">
        {etiqueta}
      </Label>
      <Input
        id={`materia-${campo}`}
        type="number"
        min={0}
        className="h-8 w-full"
        value={borrador[campo]}
        aria-invalid={intento && !!errores[campo]}
        onChange={(e) => cambiar({ [campo]: e.target.value })}
      />
    </div>
  )
  const casilla = (campo: 'requiereComputo' | 'requiereProyector' | 'optativa', etiqueta: string, ayuda: string) => (
    <span className="flex items-center gap-1">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-primary" checked={borrador[campo]} onChange={(e) => cambiar({ [campo]: e.target.checked })} />
        {etiqueta}
      </label>
      <Ayuda texto={ayuda} />
    </span>
  )
  return (
    <form
      className="space-y-3"
      aria-label={id ? 'Editar materia' : 'Agregar materia'}
      onSubmit={(e) => {
        e.preventDefault()
        onGuardar()
      }}
    >
      <h3 className="font-semibold leading-tight">{id ? 'Editar materia' : 'Agregar materia'}</h3>
      <div className="space-y-1">
        <Label htmlFor="materia-nombre" className="text-xs text-muted-foreground">
          Nombre
        </Label>
        <Input id="materia-nombre" className="h-8 w-full" value={borrador.nombre} aria-invalid={intento && !!errores.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="materia-semestre" className="text-xs text-muted-foreground">
          Semestre
        </Label>
        <select
          id="materia-semestre"
          aria-label="Semestre de la materia"
          className="h-8 w-full rounded-md border bg-background px-2 text-sm"
          value={borrador.semestre}
          onChange={(e) => cambiar({ semestre: Number(e.target.value) })}
        >
          {[...new Set([...SEMESTRES, borrador.semestre])]
            .sort((a, b) => a - b)
            .map((s) => (
              <option key={s} value={s}>
                {ordinal(s)}
              </option>
            ))}
        </select>
      </div>
      {horas('hc', 'Horas de clase (HC)')}
      {horas('hl', 'Horas de laboratorio (HL)')}
      {horas('ht', 'Horas de taller (HT)')}
      <div className="space-y-2">
        {casilla('requiereComputo', 'Laboratorio en sala de cómputo', 'El componente HL necesita salón con computadoras')}
        {casilla('requiereProyector', 'Proyector', 'Todos los componentes necesitan salón con proyector')}
        {casilla('optativa', 'Optativa', 'No entra sola a los grupos de su semestre; se agrega a mano')}
      </div>
      <p className="text-xs text-muted-foreground">
        Id: <span className="font-mono break-all">{idMostrado}</span>
        {id ? ' (no cambia)' : ' (se genera del nombre)'}
      </p>
      {intento && !valido && <p className="text-xs text-destructive">{Object.values(errores).join(' ')}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm">
          {id ? 'Guardar' : 'Agregar'}
        </Button>
        {id ? (
          <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={onQuitar}>
            <Trash2 /> Quitar materia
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
