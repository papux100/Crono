import { useMemo, useRef, useState } from 'react'
import { Check, FileJson, FilePlus, FolderOpen, Landmark, Menu, PanelRight, Pencil, Play, Save, TriangleAlert, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Ayuda } from '@/componentes/Ayuda'
import { cargar, cargarEjemplo, ejemplo, guardar, leerArchivo } from '@/lib/archivo'
import { cambiosDesdeAbrir, unirLista } from '@/lib/cambios'
import { cambiarDatosProyecto, proyectoNuevo, validarDatosProyecto, type DatosProyecto, type Inicio } from '@/lib/proyecto'
import { cn } from '@/lib/utils'
import { useInterfaz, type Origen } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const NOMBRE_ORIGEN: Record<Origen, string> = {
  sintetico: 'Ejemplo sintético',
  publicado: 'Horario publicado',
  archivo: 'Archivo abierto',
  corrida: 'Horario generado',
  nuevo: 'Proyecto nuevo',
}

export function BarraSuperior() {
  const configuracion = useProyecto((e) => e.proyecto.configuracion)
  const origen = useInterfaz((e) => e.origen)
  const proyecto = useProyecto((e) => e.proyecto)
  const alAbrir = useInterfaz((e) => e.proyectoAlAbrir)
  const cambios = useMemo(() => cambiosDesdeAbrir(proyecto, alAbrir), [proyecto, alAbrir])
  const modificado = cambios.length > 0
  const respaldo = useInterfaz((e) => e.respaldo)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const irA = useInterfaz((e) => e.irA)
  const entrada = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState(false)
  const [creando, setCreando] = useState(false)
  const sinGuardar = useInterfaz((e) => e.guardado) !== proyecto
  const actualizar = useProyecto((e) => e.actualizar)
  const menuAbierto = useInterfaz((e) => e.menuAbierto)
  const panelAbierto = useInterfaz((e) => e.panelAbierto)
  const setMenuAbierto = useInterfaz((e) => e.setMenuAbierto)
  const setPanelAbierto = useInterfaz((e) => e.setPanelAbierto)

  const abrir = async (archivo: File | undefined) => {
    if (!archivo) return
    try {
      cargar(await leerArchivo(archivo), 'archivo')
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <header className="flex flex-wrap items-center gap-2 border-b bg-background px-3 py-2 sm:px-4">
      {/* Menú en cajón: solo debajo de lg. */}
      <Button
        variant="ghost"
        size="icon"
        className="-ml-1 size-8 lg:hidden"
        aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={menuAbierto}
        onClick={() => (setMenuAbierto(!menuAbierto), setPanelAbierto(false))}
      >
        <Menu />
      </Button>
      {/* Logo: el ícono (el mismo del favicon) y el nombre en texto, que sigue al tema con dark:. */}
      <span className="flex shrink-0 items-center gap-2">
        <img src="/apple-touch-icon.png" alt="" className="size-7 rounded-md" />
        <span className="text-xl font-extrabold tracking-tight text-[#0D1E3E] dark:text-white">CRONO</span>
      </span>
      {/* Debajo de md, carrera, origen y acciones bajan a una segunda fila (order-last). */}
      <div className="order-last flex min-w-0 flex-wrap items-center gap-2 md:order-none md:mr-2">
        {editando && !corriendo ? (
          <DatosProyectoEditor
            inicial={{ carrera: configuracion.carrera, periodo: configuracion.periodo }}
            onGuardar={(datos) => {
              actualizar((p) => cambiarDatosProyecto(p, datos))
              setEditando(false)
            }}
            onCancelar={() => setEditando(false)}
          />
        ) : (
          <button
            type="button"
            className="group flex items-center gap-1 rounded px-1 text-sm text-muted-foreground hover:bg-accent disabled:hover:bg-transparent"
            title="Editar carrera y periodo"
            disabled={corriendo}
            onClick={() => setEditando(true)}
          >
            {configuracion.carrera} · {configuracion.periodo}
            <Pencil className="size-3 opacity-0 group-hover:opacity-60" />
          </button>
        )}
        <Badge variant="secondary" title={modificado ? `Desde que se abrió el proyecto cambió: ${unirLista(cambios)}.` : undefined}>
          {NOMBRE_ORIGEN[origen]}
          {modificado && ' (modificado)'}
        </Badge>
      </div>

      {/* Acciones: solo íconos (con title) debajo de xl; con texto desde xl. */}
      <div className="order-last flex flex-wrap items-center gap-1 md:order-none">
        <input
          ref={entrada}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            void abrir(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <Button variant="ghost" size="sm" title="Nuevo proyecto" disabled={corriendo} onClick={() => setCreando(true)}>
          <FilePlus /> <span className="sr-only xl:not-sr-only">Nuevo proyecto</span>
        </Button>
        <Button variant="ghost" size="sm" title="Abrir" disabled={corriendo} onClick={() => entrada.current?.click()}>
          <FolderOpen /> <span className="sr-only xl:not-sr-only">Abrir</span>
        </Button>
        <Button variant="ghost" size="sm" title="Guardar" onClick={guardar}>
          <Save /> <span className="sr-only xl:not-sr-only">Guardar</span>
        </Button>
        <Button variant="ghost" size="sm" title="Cargar ejemplo" disabled={corriendo} onClick={() => cargarEjemplo('sintetico')}>
          <FileJson /> <span className="sr-only xl:not-sr-only">Cargar ejemplo</span>
        </Button>
        <Button variant="ghost" size="sm" title="Cargar horario publicado" disabled={corriendo} onClick={() => cargarEjemplo('publicado')}>
          <Landmark /> <span className="sr-only xl:not-sr-only">Cargar horario publicado</span>
        </Button>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        {error && <span className="text-sm text-destructive">{error}</span>}
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {respaldo ? `Respaldo ${respaldo.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </span>
        {/* Panel derecho en cajón: solo debajo de xl. */}
        <Button
          variant="outline"
          size="icon"
          className="size-8 xl:hidden"
          aria-label={panelAbierto ? 'Cerrar panel' : 'Abrir panel'}
          title="Detalles y Algoritmo"
          aria-expanded={panelAbierto}
          onClick={() => (setPanelAbierto(!panelAbierto), setMenuAbierto(false))}
        >
          <PanelRight />
        </Button>
        <Button size="sm" onClick={() => irA('ejecutar')}>
          <Play /> Ejecutar
        </Button>
      </div>

      {creando && !corriendo && (
        <div className="basis-full">
          <FormularioNuevoProyecto
            inicial={{ carrera: configuracion.carrera, periodo: configuracion.periodo }}
            sinGuardar={sinGuardar}
            onGuardar={guardar}
            onCrear={(datos, inicio) => {
              cargar(proyectoNuevo(ejemplo('sintetico'), datos, inicio), 'nuevo')
              setCreando(false)
            }}
            onCancelar={() => setCreando(false)}
          />
        </div>
      )}
    </header>
  )
}

/**
 * Campos Carrera y Periodo de la barra superior (texto, no vacíos). Guarda con el botón o con Enter;
 * Escape cancela.
 */
export function DatosProyectoEditor({
  inicial,
  onGuardar,
  onCancelar,
}: {
  inicial: DatosProyecto
  onGuardar: (datos: DatosProyecto) => void
  onCancelar: () => void
}) {
  const [datos, setDatos] = useState(inicial)
  const errores = validarDatosProyecto(datos)
  const valido = Object.keys(errores).length === 0
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && valido) onGuardar(datos)
    if (e.key === 'Escape') onCancelar()
  }
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Carrera y periodo">
      <Input
        aria-label="Carrera"
        className="h-7 w-28 text-sm"
        value={datos.carrera}
        aria-invalid={!!errores.carrera}
        title={errores.carrera}
        onChange={(e) => setDatos({ ...datos, carrera: e.target.value })}
        onKeyDown={teclas}
      />
      <Input
        aria-label="Periodo"
        className="h-7 w-24 text-sm"
        value={datos.periodo}
        aria-invalid={!!errores.periodo}
        title={errores.periodo}
        onChange={(e) => setDatos({ ...datos, periodo: e.target.value })}
        onKeyDown={teclas}
      />
      <Button size="icon" variant="ghost" className="size-7" aria-label="Guardar carrera y periodo" disabled={!valido} onClick={() => onGuardar(datos)}>
        <Check />
      </Button>
      <Button size="icon" variant="ghost" className="size-7" aria-label="Cancelar" onClick={onCancelar}>
        <X />
      </Button>
      {!valido && <span className="text-xs text-destructive">{Object.values(errores).join(' ')}</span>}
    </div>
  )
}

const INICIOS: { inicio: Inicio; nombre: string; detalle: string }[] = [
  {
    inicio: 'plantilla',
    nombre: 'Plantilla ISyTE',
    detalle: 'Configuración, materias, salones y restricciones del ejemplo; sin grupos, profesores ni horario.',
  },
  { inicio: 'blanco', nombre: 'En blanco', detalle: 'Solo la configuración (días y horas); todo lo demás vacío.' },
]

/**
 * Formulario "Nuevo proyecto": carrera, periodo y con qué empezar. Si hay cambios sin guardar, avisa
 * antes y ofrece Guardar. El proyecto nuevo pasa a ser la base de "(modificado)" y Restablecer.
 */
export function FormularioNuevoProyecto({
  inicial,
  sinGuardar,
  onGuardar,
  onCrear,
  onCancelar,
}: {
  inicial: DatosProyecto
  sinGuardar: boolean
  onGuardar: () => void
  onCrear: (datos: DatosProyecto, inicio: Inicio) => void
  onCancelar: () => void
}) {
  const [datos, setDatos] = useState(inicial)
  const [inicio, setInicio] = useState<Inicio>('plantilla')
  const errores = validarDatosProyecto(datos)
  const valido = Object.keys(errores).length === 0
  return (
    <div className="mt-1 space-y-3 rounded-md border bg-muted/30 p-3 text-sm" role="group" aria-label="Nuevo proyecto">
      <div className="font-medium">Nuevo proyecto</div>
      {sinGuardar && (
        <div className="flex flex-wrap items-center gap-2 text-amber-700 dark:text-amber-400" role="status">
          <TriangleAlert className="size-4 shrink-0" />
          <span>Hay cambios sin guardar en el proyecto actual; se pierden al crear el nuevo.</span>
          <Button size="sm" variant="outline" className="text-foreground" onClick={onGuardar}>
            <Save /> Guardar antes
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Carrera</span>
          <Input className="h-8 w-40" value={datos.carrera} aria-invalid={!!errores.carrera} onChange={(e) => setDatos({ ...datos, carrera: e.target.value })} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Periodo</span>
          <Input className="h-8 w-32" value={datos.periodo} aria-invalid={!!errores.periodo} onChange={(e) => setDatos({ ...datos, periodo: e.target.value })} />
        </label>
      </div>
      <div className="space-y-1" role="radiogroup" aria-label="Empezar con">
        <div className="text-xs text-muted-foreground">Empezar con</div>
        {INICIOS.map((x) => (
          <div key={x.inicio} className="flex w-full max-w-xl items-center gap-2">
            <button
              type="button"
              role="radio"
              aria-checked={inicio === x.inicio}
              onClick={() => setInicio(x.inicio)}
              className={cn('block flex-1 rounded-md border px-3 py-1.5 text-left', inicio === x.inicio ? 'border-primary bg-background' : 'hover:bg-accent')}
            >
              <span className="font-medium">{x.nombre}</span>
            </button>
            <Ayuda texto={x.detalle} />
          </div>
        ))}
      </div>
      {!valido && <p className="text-xs text-destructive">{Object.values(errores).join(' ')}</p>}
      <div className="flex gap-2">
        <Button size="sm" disabled={!valido} onClick={() => onCrear(datos, inicio)}>
          <FilePlus /> Crear proyecto
        </Button>
        <Button size="sm" variant="outline" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}
