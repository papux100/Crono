import { useRef, useState } from 'react'
import { CalendarDays, FileJson, FolderOpen, Landmark, Play, Save } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cargar, cargarEjemplo, descargar, leerArchivo } from '@/lib/archivo'
import { asignacionesModificadas } from '@/lib/asignaciones'
import { disponibilidadModificada } from '@/lib/pincel'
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
  const profesores = useProyecto((e) => e.proyecto.profesores)
  const alAbrir = useInterfaz((e) => e.profesoresAlAbrir)
  const asignaciones = useProyecto((e) => e.proyecto.asignaciones)
  const asignacionesAlAbrir = useInterfaz((e) => e.asignacionesAlAbrir)
  const cambios = [
    disponibilidadModificada(profesores, alAbrir) && 'la disponibilidad o las materias de algún profesor',
    asignacionesModificadas(asignaciones, asignacionesAlAbrir) && 'el profesor de alguna asignación',
  ].filter(Boolean)
  const modificado = cambios.length > 0
  const respaldo = useInterfaz((e) => e.respaldo)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const irA = useInterfaz((e) => e.irA)
  const entrada = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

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
        <CalendarDays className="size-5" />
        <span className="text-lg font-semibold tracking-tight">CRONO</span>
        <span className="text-sm text-muted-foreground">
          {configuracion.carrera} · {configuracion.periodo}
        </span>
        <Badge variant="secondary" title={modificado ? `Cambió ${cambios.join(' y ')} desde que se abrió el proyecto` : undefined}>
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
