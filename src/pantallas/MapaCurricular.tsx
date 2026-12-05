// Pantalla Mapa curricular (docs/contexto.md, sección 6): una columna por semestre con una tarjeta por
// materia (horas HC, HL y HT, cómputo, proyector) y las optativas aparte. Agrega, edita y quita
// materias; los cambios se propagan a los grupos existentes con una confirmación previa que dice qué
// pasa (`src/lib/materias.ts`).
//
// También mueve materias de semestre, agrega y quita semestres y reordena columnas. Todo lo que se
// arrastra (arrastre nativo de HTML5, sin dependencias) también se puede hacer con un menú: "Mover a" en
// cada tarjeta y los botones de cada columna.

import { useState } from 'react'
import { BookPlus, ChevronLeft, ChevronRight, Columns3, Cpu, GripVertical, Pencil, Projector, Trash2, TriangleAlert } from 'lucide-react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AvisoSubgrupos } from '@/componentes/AvisoSubgrupos'
import { Confirmacion } from '@/componentes/Confirmacion'
import {
  agregarMateria,
  columnasVacias,
  editarMateria,
  efectoVacio,
  idDeMateria,
  moverMateria,
  puedeQuitarSemestre,
  quitarMateria,
  quitarSemestre,
  reordenarColumnas,
  semestresDelMapa,
  siguienteSemestre,
  SEMESTRE_MAX,
  SEMESTRE_MIN,
  textoEfecto,
  textoEfectoPorGrupo,
  validarMateria,
  type DatosMateria,
  type Efecto,
  type TextoMateria,
} from '@/lib/materias'
import { cn } from '@/lib/utils'
import type { Materia, Proyecto } from '@/modelo'
import { useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const ordinal = (n: number) => `${n}.º semestre`
const SEMESTRES = Array.from({ length: SEMESTRE_MAX - SEMESTRE_MIN + 1 }, (_, i) => SEMESTRE_MIN + i)

/** Cambio que espera confirmación: qué dice y cómo se aplica sobre el proyecto vigente. */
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

type Formulario = { modo: 'agregar'; semestre: number } | { modo: 'editar'; id: string }

/** Nombres de materia para el texto del efecto: los del resultado (nuevas y renombradas) y los de antes (quitadas). */
const nombresPara = (antes: Proyecto, despues: Proyecto): Pick<Proyecto, 'materias' | 'profesores'> => ({
  materias: [...despues.materias, ...antes.materias],
  profesores: antes.profesores,
})

export function MapaCurricular() {
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const [formulario, setFormulario] = useState<Formulario | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const vacios = useInterfaz((e) => e.semestresVacios)
  const setVacios = useInterfaz((e) => e.setSemestresVacios)
  const columnas = semestresDelMapa(proyecto, vacios)
  const siguiente = siguienteSemestre(columnas)
  const aplicar = (pend: Pick<Pendiente, 'aplicar' | 'despues'>) => {
    actualizar(pend.aplicar)
    pend.despues?.()
    setPendiente(null)
  }

  /** Aplica directo si no cambia ningún grupo; si no, pide confirmación con el efecto. */
  const proponer = (r: { proyecto: Proyecto; efecto: Efecto }, pend: Omit<Pendiente, 'lineas'>, siempre = false) => {
    setFormulario(null)
    if (!siempre && efectoVacio(r.efecto)) aplicar(pend)
    else setPendiente({ ...pend, lineas: textoEfecto(r.efecto, nombresPara(proyecto, r.proyecto)) })
  }
  const agregar = (datos: DatosMateria) =>
    proponer(agregarMateria(proyecto, datos), { titulo: `¿Agregar ${datos.nombre.trim()}?`, confirmar: 'Agregar materia', aplicar: (p) => agregarMateria(p, datos).proyecto })
  const editar = (m: Materia, datos: DatosMateria) =>
    proponer(editarMateria(proyecto, m.id, datos), {
      titulo: `¿Guardar los cambios de ${m.nombre}?`,
      confirmar: 'Guardar cambios',
      aplicar: (p) => editarMateria(p, m.id, datos).proyecto,
    })
  const quitar = (m: Materia) =>
    proponer(quitarMateria(proyecto, m.id), { titulo: `¿Quitar ${m.nombre}?`, confirmar: `Quitar ${m.nombre}`, aplicar: (p) => quitarMateria(p, m.id).proyecto }, true)
  const mover = (m: Materia, semestre: number) => {
    if (semestre === m.semestre) return
    proponer(moverMateria(proyecto, m.id, semestre), {
      titulo: `¿Mover ${m.nombre} a ${ordinal(semestre)}?`,
      confirmar: 'Mover materia',
      aplicar: (p) => moverMateria(p, m.id, semestre).proyecto,
    })
  }
  const recordarVacias = () => setVacios(columnasVacias(useProyecto.getState().proyecto, columnas))
  const agregarSemestre = () => siguiente !== null && setVacios([...vacios, siguiente])
  const quitarColumna = (s: number) => {
    setFormulario(null)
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
      lineas,
      aplicar: (p) => quitarSemestre(p, s).proyecto,
      despues: () => setVacios(useInterfaz.getState().semestresVacios.filter((x) => x !== s)),
    })
  }
  const reordenar = (desde: number, hasta: number) => {
    if (desde === hasta || hasta < 0 || hasta >= columnas.length) return
    setFormulario(null)
    const r = reordenarColumnas(proyecto, columnas, desde, hasta)
    const cambian = [...r.nuevoSemestre].filter(([a, b]) => a !== b).map(([a, b]) => `${a}.º → ${b}.º`)
    setPendiente({
      titulo: `¿Mover la columna de ${ordinal(columnas[desde])} al lugar del ${columnas[hasta]}.º?`,
      confirmar: 'Mover columna',
      lineas: [
        `Las materias cambian de semestre: ${cambian.join(', ')}. Los grupos conservan su clave y su semestre, y las restricciones por semestre, su número.`,
        ...textoEfectoPorGrupo(r.efecto, proyecto),
      ],
      aplicar: (p) => reordenarColumnas(p, columnas, desde, hasta).proyecto,
      despues: recordarVacias,
    })
  }

  const editada = formulario?.modo === 'editar' ? proyecto.materias.find((m) => m.id === formulario.id) : undefined
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">Mapa curricular</h1>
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
        <Button size="sm" variant="outline" disabled={corriendo} onClick={() => setFormulario({ modo: 'agregar', semestre: columnas[0] ?? SEMESTRE_MIN })}>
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

      {formulario && !corriendo && (
        <FormularioMateria
          key={formulario.modo === 'editar' ? formulario.id : `nueva-${formulario.semestre}`}
          inicial={
            editada ?? { nombre: '', semestre: formulario.modo === 'agregar' ? formulario.semestre : SEMESTRE_MIN, hc: 2, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true }
          }
          id={editada?.id}
          existentes={proyecto.materias.map((m) => m.id)}
          onGuardar={(datos) => (editada ? editar(editada, datos) : agregar(datos))}
          onCancelar={() => setFormulario(null)}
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
                deshabilitado={corriendo}
                onAgregar={() => setFormulario({ modo: 'agregar', semestre: s })}
                onEditar={(m) => setFormulario({ modo: 'editar', id: m.id })}
                onQuitar={quitar}
                onMover={mover}
                onMoverColumna={(hasta) => reordenar(i, hasta)}
                onQuitarSemestre={() => quitarColumna(s)}
                onSoltarMateria={(id) => {
                  const m = proyecto.materias.find((x) => x.id === id)
                  if (m) mover(m, s)
                }}
                onSoltarColumna={(desde) => reordenar(desde, i)}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Arrastra una tarjeta a otra columna para cambiar su semestre, o arrastra el encabezado de una columna para reordenarlas (la posición es el número de
            semestre). También se puede con "Mover a" en cada tarjeta y las flechas de cada columna.
          </p>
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
  deshabilitado,
  onAgregar,
  onEditar,
  onQuitar,
  onMover,
  onMoverColumna,
  onQuitarSemestre,
  onSoltarMateria,
  onSoltarColumna,
}: {
  semestre: number
  indice: number
  total: number
  proyecto: Proyecto
  deshabilitado: boolean
  onAgregar: () => void
  onEditar: (m: Materia) => void
  onQuitar: (m: Materia) => void
  onMover: (m: Materia, semestre: number) => void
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
      deshabilitado={deshabilitado}
      onEditar={() => onEditar(m)}
      onQuitar={() => onQuitar(m)}
      onMover={(s) => onMover(m, s)}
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

function TarjetaMateria({
  materia: m,
  grupos,
  deshabilitado,
  onEditar,
  onQuitar,
  onMover,
}: {
  materia: Materia
  grupos: string[]
  deshabilitado: boolean
  onEditar: () => void
  onQuitar: () => void
  onMover: (semestre: number) => void
}) {
  return (
    <article
      className={cn('space-y-1 rounded-md border bg-background p-2 text-sm', m.optativa && 'border-dashed', !deshabilitado && 'cursor-grab')}
      aria-label={m.nombre}
      draggable={!deshabilitado}
      onDragStart={(e) => {
        e.stopPropagation()
        e.dataTransfer.setData(ARRASTRE_MATERIA, m.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <div className="flex items-start gap-1">
        <span className="min-w-0 flex-1 leading-tight font-medium">{m.nombre}</span>
        <Button size="icon" variant="ghost" className="size-6" aria-label={`Editar ${m.nombre}`} disabled={deshabilitado} onClick={onEditar}>
          <Pencil />
        </Button>
        <Button size="icon" variant="ghost" className="size-6" aria-label={`Quitar ${m.nombre}`} disabled={deshabilitado} onClick={onQuitar}>
          <Trash2 />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <span className="tabular-nums">{`HC ${m.hc} · HL ${m.hl} · HT ${m.ht}`}</span>
        {m.requiereComputo && m.hl > 0 && <Cpu className="size-3.5 text-muted-foreground" aria-label="Laboratorio en sala de cómputo" />}
        {m.requiereProyector && <Projector className="size-3.5 text-muted-foreground" aria-label="Requiere proyector" />}
        {m.optativa && <Badge variant="outline">optativa</Badge>}
      </div>
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{grupos.length ? `En ${grupos.join(', ')}` : 'En ningún grupo'}</p>
        <select
          aria-label={`Mover ${m.nombre} a otro semestre`}
          className="h-6 rounded border bg-background px-1 text-xs"
          value=""
          disabled={deshabilitado}
          onChange={(e) => e.target.value && onMover(Number(e.target.value))}
        >
          <option value="">Mover a…</option>
          {SEMESTRES.filter((s) => s !== m.semestre).map((s) => (
            <option key={s} value={s}>
              {`Mover a ${ordinal(s)}`}
            </option>
          ))}
        </select>
      </div>
    </article>
  )
}

/** Confirmación de un cambio del mapa: lo que pasará en los grupos, en frases. */
export function ConfirmarCambioMapa({
  titulo,
  confirmar,
  lineas,
  onConfirmar,
  onCancelar,
}: {
  titulo: string
  confirmar: string
  lineas: readonly string[]
  onConfirmar: () => void
  onCancelar: () => void
}) {
  return (
    <Confirmacion titulo={titulo} confirmar={confirmar} onConfirmar={onConfirmar} onCancelar={onCancelar}>
      <ul className="list-disc space-y-0.5 pl-4">
        {lineas.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </Confirmacion>
  )
}

/**
 * Formulario para agregar o editar una materia: nombre, semestre, horas, cómputo, proyector y optativa.
 * Al agregar muestra el id que se generará del nombre; al editar, el id fijo.
 */
export function FormularioMateria({
  inicial,
  id,
  existentes,
  onGuardar,
  onCancelar,
}: {
  inicial: DatosMateria
  /** Id de la materia que se edita; sin él, se agrega una nueva. */
  id?: string
  existentes: readonly string[]
  onGuardar: (datos: DatosMateria) => void
  onCancelar: () => void
}) {
  const [texto, setTexto] = useState<TextoMateria>({ nombre: inicial.nombre, hc: String(inicial.hc), hl: String(inicial.hl), ht: String(inicial.ht) })
  const [semestre, setSemestre] = useState(inicial.semestre)
  const [casillas, setCasillas] = useState({ requiereComputo: inicial.requiereComputo, requiereProyector: inicial.requiereProyector, optativa: !!inicial.optativa })
  const [intento, setIntento] = useState(false)
  const errores = validarMateria(texto)
  const valido = Object.keys(errores).length === 0
  const idMostrado = id ?? idDeMateria(texto.nombre, existentes)
  const enviar = () => {
    setIntento(true)
    if (!valido) return
    onGuardar({
      nombre: texto.nombre.trim(),
      semestre,
      hc: Number(texto.hc),
      hl: Number(texto.hl),
      ht: Number(texto.ht),
      requiereComputo: casillas.requiereComputo,
      requiereProyector: casillas.requiereProyector,
      ...(casillas.optativa ? { optativa: true } : {}),
    })
  }
  const horas = (campo: 'hc' | 'hl' | 'ht', etiqueta: string) => (
    <div className="space-y-1">
      <Label htmlFor={`materia-${campo}`} className="text-xs text-muted-foreground">
        {etiqueta}
      </Label>
      <Input
        id={`materia-${campo}`}
        type="number"
        min={0}
        className="h-8 w-16"
        value={texto[campo]}
        aria-invalid={intento && !!errores[campo]}
        onChange={(e) => setTexto({ ...texto, [campo]: e.target.value })}
      />
    </div>
  )
  const casilla = (campo: keyof typeof casillas, etiqueta: string, ayuda: string) => (
    <label className="flex items-center gap-2 text-sm" title={ayuda}>
      <input type="checkbox" className="size-4 accent-primary" checked={casillas[campo]} onChange={(e) => setCasillas({ ...casillas, [campo]: e.target.checked })} />
      {etiqueta}
    </label>
  )
  return (
    <form
      className="space-y-3 rounded-md border p-3"
      aria-label={id ? 'Editar materia' : 'Agregar materia'}
      onSubmit={(e) => {
        e.preventDefault()
        enviar()
      }}
    >
      <div className="text-sm font-medium">{id ? 'Editar materia' : 'Agregar materia'}</div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="materia-nombre" className="text-xs text-muted-foreground">
            Nombre
          </Label>
          <Input
            id="materia-nombre"
            className="h-8 w-72"
            value={texto.nombre}
            aria-invalid={intento && !!errores.nombre}
            onChange={(e) => setTexto({ ...texto, nombre: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="materia-semestre" className="text-xs text-muted-foreground">
            Semestre
          </Label>
          <select
            id="materia-semestre"
            className="h-8 rounded-md border bg-background px-2 text-sm"
            value={semestre}
            onChange={(e) => setSemestre(Number(e.target.value))}
          >
            {[...new Set([...SEMESTRES, inicial.semestre])]
              .sort((a, b) => a - b)
              .map((s) => (
                <option key={s} value={s}>
                  {ordinal(s)}
                </option>
              ))}
          </select>
        </div>
        {horas('hc', 'HC')}
        {horas('hl', 'HL')}
        {horas('ht', 'HT')}
      </div>
      <div className="flex flex-wrap gap-4">
        {casilla('requiereComputo', 'Laboratorio en sala de cómputo', 'El componente HL necesita salón con computadoras')}
        {casilla('requiereProyector', 'Proyector', 'Todos los componentes necesitan salón con proyector')}
        {casilla('optativa', 'Optativa', 'No entra sola a los grupos de su semestre; se agrega a mano')}
      </div>
      <p className="text-xs text-muted-foreground">
        Id: <span className="font-mono">{idMostrado}</span>
        {id ? ' (no cambia)' : ' (se genera del nombre)'}
      </p>
      {intento && !valido && <p className="text-xs text-destructive">{Object.values(errores).join(' ')}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          {id ? 'Guardar' : 'Agregar'}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}
