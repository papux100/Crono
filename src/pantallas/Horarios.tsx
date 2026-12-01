import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Cuadricula, LeyendaCuadricula } from '@/componentes/cuadricula/Cuadricula'
import { useEvaluacion } from '@/lib/evaluacion'
import { armarVista } from '@/lib/vista'
import { useInterfaz, type TipoVista } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

const NOMBRE_TIPO: Record<TipoVista, string> = { grupo: 'Grupo', profesor: 'Profesor', salon: 'Salón' }

export function Horarios() {
  const proyecto = useProyecto((e) => e.proyecto)
  const vista = useInterfaz((e) => e.vista)
  const verVista = useInterfaz((e) => e.verVista)
  const seleccionada = useInterfaz((e) => e.claseSeleccionada)
  const seleccionarClase = useInterfaz((e) => e.seleccionarClase)
  const irA = useInterfaz((e) => e.irA)
  const { conChoque } = useEvaluacion()

  const opciones = useMemo(() => {
    if (vista.tipo === 'grupo') return proyecto.grupos.map((g) => ({ id: g.id, nombre: `${g.id} · ${g.semestre}.º semestre · ${g.alumnos} alumnos · ${g.turno}` }))
    if (vista.tipo === 'profesor') return proyecto.profesores.map((p) => ({ id: p.id, nombre: p.id }))
    return proyecto.salones.map((s) => ({ id: s.id, nombre: s.virtual ? `${s.id} · en línea` : `${s.id} · ${s.capacidad} lugares${s.computadoras ? ' · cómputo' : ''}` }))
  }, [proyecto, vista.tipo])

  const datos = useMemo(() => armarVista(proyecto, vista.tipo, vista.id, conChoque), [proyecto, vista, conChoque])
  const { configuracion } = proyecto

  const cambiarTipo = (tipo: TipoVista) => {
    const lista = tipo === 'grupo' ? proyecto.grupos : tipo === 'profesor' ? proyecto.profesores : proyecto.salones
    verVista(tipo, lista[0]?.id ?? null)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">Horarios</h1>
        <Select value={vista.tipo} onValueChange={(v) => cambiarTipo(v as TipoVista)}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(NOMBRE_TIPO) as TipoVista[]).map((t) => (
              <SelectItem key={t} value={t}>
                {NOMBRE_TIPO[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={vista.id ?? ''} onValueChange={(id) => verVista(vista.tipo, id)} disabled={opciones.length === 0}>
          <SelectTrigger className="w-80">
            <SelectValue placeholder={vista.tipo === 'profesor' ? 'Este proyecto no tiene profesores' : 'Elige uno'} />
          </SelectTrigger>
          <SelectContent>
            {opciones.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
          <span>
            {datos.bloques.length} clases · {datos.horas} horas-salón
          </span>
          {datos.conChoque > 0 ? (
            <Badge variant="destructive">{datos.conChoque} con violación dura</Badge>
          ) : (
            datos.bloques.length > 0 && <Badge variant="secondary">Sin violaciones duras</Badge>
          )}
        </div>
      </div>

      {datos.bloques.length === 0 && vista.id && (
        <p className="text-sm text-muted-foreground">
          Este horario no tiene clases.{' '}
          <button type="button" className="underline" onClick={() => irA('ejecutar')}>
            Ve a Ejecutar
          </button>{' '}
          para generar uno.
        </p>
      )}

      <Cuadricula
        dias={configuracion.dias}
        horaInicio={configuracion.horaInicio}
        horaFin={configuracion.horaFin}
        bloques={datos.bloques}
        sombras={datos.sombras}
        seleccionado={seleccionada}
        onSeleccionar={seleccionarClase}
      />
      <LeyendaCuadricula tipos={vista.tipo === 'profesor' ? ['restriccion', 'ocupado', 'prefiereNo'] : vista.tipo === 'salon' ? ['restriccion', 'ocupado'] : ['restriccion']} />
    </div>
  )
}
