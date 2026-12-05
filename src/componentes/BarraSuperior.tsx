import { useMemo, useRef, useState } from 'react'
import { FileJson, FolderOpen, Landmark, Play, Save } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cargar, cargarEjemplo, descargar, leerArchivo } from '@/lib/archivo'
import { cambiosDesdeAbrir, unirLista } from '@/lib/cambios'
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
        <span className="text-sm text-muted-foreground">
          {configuracion.carrera} · {configuracion.periodo}
        </span>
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
