import { useMemo, useRef, useState } from 'react'
import { Check, FileJson, FolderOpen, Landmark, Pencil, Play, Save, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cargar, cargarEjemplo, descargar, leerArchivo } from '@/lib/archivo'
import { cambiosDesdeAbrir, unirLista } from '@/lib/cambios'
import { cambiarDatosProyecto, validarDatosProyecto, type DatosProyecto } from '@/lib/proyecto'
import { useInterfaz, type Origen } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const NOMBRE_ORIGEN: Record<Origen, string> = {
  sintetico: 'Ejemplo sintético',
  publicado: 'Horario publicado',
  archivo: 'Archivo abierto',
  corrida: 'Horario generado',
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
  const actualizar = useProyecto((e) => e.actualizar)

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
    <header className="flex flex-wrap items-center gap-2 border-b bg-background px-4 py-2">
      <div className="mr-2 flex items-center gap-2">
        {/* La app no usa la clase .dark, así que solo va el logo para fondo claro. */}
        <img src="/crono-logo.png" alt="CRONO" className="h-7 w-auto" />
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

      <div className="flex flex-wrap items-center gap-1">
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
        <Button variant="ghost" size="sm" disabled={corriendo} onClick={() => entrada.current?.click()}>
          <FolderOpen /> Abrir
        </Button>
        <Button variant="ghost" size="sm" onClick={() => descargar(useProyecto.getState().proyecto)}>
          <Save /> Guardar
        </Button>
        <Button variant="ghost" size="sm" disabled={corriendo} onClick={() => cargarEjemplo('sintetico')}>
          <FileJson /> Cargar ejemplo
        </Button>
        <Button variant="ghost" size="sm" disabled={corriendo} onClick={() => cargarEjemplo('publicado')}>
          <Landmark /> Cargar horario publicado
        </Button>
      </div>

      <div className="ml-auto flex items-center gap-3">
        {error && <span className="text-sm text-destructive">{error}</span>}
        <span className="text-xs text-muted-foreground">
          {respaldo ? `Respaldo ${respaldo.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </span>
        <Button size="sm" onClick={() => irA('ejecutar')}>
          <Play /> Ejecutar
        </Button>
      </div>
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
