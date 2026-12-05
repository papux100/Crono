import { useMemo } from 'react'
import { Lock, LockOpen, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Cuadricula, LeyendaCuadricula } from '@/componentes/cuadricula/Cuadricula'
import { useEvaluacion } from '@/lib/evaluacion'
import { avisoAlDesfijar, clasesDelGrupo, fijarClases, textoAvisoDesfijar } from '@/lib/fijas'
import { nombreClase } from '@/lib/formato'
import { armarVista } from '@/lib/vista'
import type { Proyecto } from '@/modelo'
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
  const actualizar = useProyecto((e) => e.actualizar)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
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

      {vista.tipo === 'grupo' && vista.id && datos.bloques.length > 0 && (
        <FijarGrupo
          proyecto={proyecto}
          grupo={vista.id}
          deshabilitado={corriendo}
          onFijar={(ids, fija) => actualizar((p) => fijarClases(p, ids, fija))}
        />
      )}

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

/**
 * Fijar o desfijar todas las clases de un grupo (modo corrección). Antes de desfijar avisa de las que
 * están en salón virtual o fuera del horario; no lo bloquea.
 */
export function FijarGrupo({
  proyecto,
  grupo,
  deshabilitado,
  onFijar,
}: {
  proyecto: Proyecto
  grupo: string
  deshabilitado: boolean
  onFijar: (ids: string[], fija: boolean) => void
}) {
  const porFijar = clasesDelGrupo(proyecto, grupo, true)
  const porDesfijar = clasesDelGrupo(proyecto, grupo, false)
  const conAviso = porDesfijar.flatMap((c) => {
    const aviso = avisoAlDesfijar(proyecto, c)
    return aviso ? [{ clase: c, aviso }] : []
  })
  const nombreMateria = (m: string) => proyecto.materias.find((x) => x.id === m)?.nombre ?? m
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">
          {porDesfijar.length} de {porDesfijar.length + porFijar.length} clases fijas
        </span>
        <Button size="sm" variant="outline" disabled={deshabilitado || porFijar.length === 0} onClick={() => onFijar(porFijar.map((c) => c.id), true)}>
          <Lock /> Fijar todas las de este grupo
        </Button>
        <Button size="sm" variant="outline" disabled={deshabilitado || porDesfijar.length === 0} onClick={() => onFijar(porDesfijar.map((c) => c.id), false)}>
          <LockOpen /> Desfijar todas las de este grupo
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Fijar es el modo corrección: al volver a ejecutar, lo no fijo se acomoda desde cero y, con "respetar fijas", las fijas se quedan donde están. Haz clic en una
        clase para fijarla o desfijarla sola.
      </p>
      {conAviso.length > 0 && (
        <ul className="space-y-1 text-xs text-amber-700">
          {conAviso.map(({ clase: c, aviso }) => (
            <li key={c.id} className="flex gap-1.5">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Si desfijas {nombreClase(c.grupo, nombreMateria(c.materia), c.componente, c.subgrupo)}: {textoAvisoDesfijar(aviso)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
