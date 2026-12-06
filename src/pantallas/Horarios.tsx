import { useEffect, useMemo, useState } from 'react'
import { Eraser, Lock, LockOpen, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Cuadricula, LeyendaCuadricula } from '@/componentes/cuadricula/Cuadricula'
import { vistaPrevia } from '@/lib/colocar'
import { useEvaluacion } from '@/lib/evaluacion'
import { avisoAlDesfijar, clasesDelGrupo, desfijadasFueraDeHorario, fijarClases, textoDesfijadaFuera } from '@/lib/fijas'
import { nombreClase } from '@/lib/formato'
import { ADVERTENCIA_SIN_FIJAR } from '@/lib/preferencias'
import { nombreProfesor } from '@/lib/profesores'
import { limpiarHorario, resumenLimpiar, type ResumenLimpiar } from '@/lib/proyecto'
import { Confirmacion } from '@/componentes/Confirmacion'
import { armarVista } from '@/lib/vista'
import type { Clase, Proyecto } from '@/modelo'
import { useInterfaz, type TipoVista } from '@/store/interfaz'
import { usePreferencias } from '@/store/preferencias'
import { useProyecto } from '@/store/proyecto'
import { acomodarEn, arrastrarClase, BarraAcomodo, marcarParaColocar, terminarArrastre } from './Acomodo'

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
  const { conChoque, excluidas } = useEvaluacion()
  const colocando = useInterfaz((e) => e.colocando)
  const arrastre = useInterfaz((e) => e.arrastre)
  const [limpiando, setLimpiando] = useState(false)
  const limpiar = resumenLimpiar(proyecto)

  const opciones = useMemo(() => {
    if (vista.tipo === 'grupo') return proyecto.grupos.map((g) => ({ id: g.id, nombre: `${g.id} · ${g.semestre}.º semestre · ${g.alumnos} alumnos · ${g.turno}` }))
    if (vista.tipo === 'profesor') return proyecto.profesores.map((p) => ({ id: p.id, nombre: nombreProfesor(proyecto.profesores, p.id) }))
    return proyecto.salones.map((s) => ({ id: s.id, nombre: s.virtual ? `${s.id} · en línea` : `${s.id} · ${s.capacidad} lugares${s.computadoras ? ' · cómputo' : ''}` }))
  }, [proyecto, vista.tipo])

  const datos = useMemo(() => armarVista(proyecto, vista.tipo, vista.id, conChoque), [proyecto, vista, conChoque])
  const desfijadasFuera = useMemo(() => desfijadasFueraDeHorario(proyecto).map((c) => nombreDeClase(proyecto, c)), [proyecto])
  const { configuracion } = proyecto

  // Vista previa mientras se coloca o se mueve algo: verde sin violaciones duras nuevas, rojo con ellas.
  const movimiento = corriendo ? null : (arrastre ?? colocando)
  const salonVista = vista.tipo === 'salon' ? (vista.id ?? undefined) : undefined
  const estados = useMemo(
    () => (movimiento ? vistaPrevia(proyecto, movimiento, excluidas, salonVista) : null),
    [proyecto, movimiento, excluidas, salonVista],
  )

  // Escape cancela el modo de clic.
  useEffect(() => {
    if (!colocando) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') marcarParaColocar(null)
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [colocando])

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
          <Button size="sm" variant="outline" disabled={corriendo || limpiar.quitadas === 0} onClick={() => setLimpiando(true)}>
            <Eraser /> Limpiar horario
          </Button>
        </div>
      </div>

      {limpiando && !corriendo && (
        <ConfirmarLimpiarHorario
          resumen={limpiar}
          onConfirmar={() => {
            actualizar(limpiarHorario)
            seleccionarClase(null)
            setLimpiando(false)
          }}
          onCancelar={() => setLimpiando(false)}
        />
      )}

      <DesfijadasFuera clases={desfijadasFuera} />

      <NotaSinFijar />

      <BarraAcomodo />

      {vista.tipo === 'grupo' && vista.id && datos.bloques.length > 0 && (
        <FijarGrupo
          key={vista.id}
          proyecto={proyecto}
          grupo={vista.id}
          deshabilitado={corriendo}
          onFijar={(ids, fija) => actualizar((p) => fijarClases(p, ids, fija))}
        />
      )}

      {opciones.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {vista.tipo === 'grupo'
            ? 'No hay grupos en este proyecto: créalos en Grupos y asignaciones.'
            : vista.tipo === 'profesor'
              ? 'No hay profesores en este proyecto: agrégalos en Profesores.'
              : 'No hay salones en este proyecto: agrégalos en Salones.'}
        </p>
      )}

      {datos.bloques.length === 0 && vista.id && (
        <p className="text-sm text-muted-foreground">
          Este horario no tiene clases.{' '}
          <button type="button" className="underline" onClick={() => irA('ejecutar')}>
            Ve a Ejecutar
          </button>{' '}
          para generar uno, o acomoda a mano los bloques por asignar del panel derecho.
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
        acomodar={{
          estados,
          onCasilla: acomodarEn,
          onSoltar: acomodarEn,
          onArrastrarClase: arrastrarClase,
          onTerminarArrastre: terminarArrastre,
          deshabilitado: corriendo,
        }}
      />
      <LeyendaCuadricula tipos={vista.tipo === 'profesor' ? ['restriccion', 'ocupado', 'prefiereNo'] : vista.tipo === 'salon' ? ['restriccion', 'ocupado'] : ['restriccion']} />
    </div>
  )
}

function nombreDeClase(proyecto: Proyecto, c: Clase): string {
  return nombreClase(c.grupo, proyecto.materias.find((m) => m.id === c.materia)?.nombre ?? c.materia, c.componente, c.subgrupo)
}

/**
 * Clases desfijadas que quedaron fuera del horario (la virtual de 21 a 23): el aviso sigue mientras no
 * se ejecute (el algoritmo las reacomoda) o hasta que se vuelvan a fijar.
 */
export function DesfijadasFuera({ clases }: { clases: readonly string[] }) {
  if (clases.length === 0) return null
  return (
    <ul className="space-y-1 rounded-md border border-amber-500/50 p-2.5 text-sm text-amber-700 dark:text-amber-400" role="status">
      {clases.map((nombre) => (
        <li key={nombre} className="flex gap-1.5">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>{textoDesfijadaFuera(nombre)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Con "Fijar lo que acomodo a mano" apagado (Configuración → Preferencias), la misma advertencia que allá. */
export function NotaSinFijar() {
  const fijarAMano = usePreferencias((e) => e.fijarAMano)
  if (fijarAMano) return null
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-500/50 p-2.5 text-sm text-amber-700 dark:text-amber-400" role="note">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>
        Lo que acomodas a mano no queda fijo (Configuración → Preferencias). {ADVERTENCIA_SIN_FIJAR}
      </span>
    </div>
  )
}

/**
 * Fijar o desfijar todas las clases de un grupo (modo corrección). Después de "Desfijar todas", si
 * alguna estaba en salón virtual, dice una sola vez cuáles dejarán de ser en línea; no lo bloquea. El
 * componente lleva `key` del grupo, así que el aviso no pasa a otro grupo.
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
  const [enLinea, setEnLinea] = useState<string[]>([])
  const porFijar = clasesDelGrupo(proyecto, grupo, true)
  const porDesfijar = clasesDelGrupo(proyecto, grupo, false)
  const desfijarTodas = () => {
    setEnLinea(porDesfijar.filter((c) => avisoAlDesfijar(proyecto, c)?.virtual).map((c) => nombreDeClase(proyecto, c)))
    onFijar(
      porDesfijar.map((c) => c.id),
      false,
    )
  }
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground">
          {porDesfijar.length} de {porDesfijar.length + porFijar.length} clases fijas
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={deshabilitado || porFijar.length === 0}
          onClick={() => {
            setEnLinea([])
            onFijar(
              porFijar.map((c) => c.id),
              true,
            )
          }}
        >
          <Lock /> Fijar todas las de este grupo
        </Button>
        <Button size="sm" variant="outline" disabled={deshabilitado || porDesfijar.length === 0} onClick={desfijarTodas}>
          <LockOpen /> Desfijar todas las de este grupo
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Fijar es el modo corrección: al volver a ejecutar, lo no fijo se acomoda desde cero y, con "respetar fijas", las fijas se quedan donde están. Haz clic en una
        clase para fijarla o desfijarla sola.
      </p>
      <AvisoDesfijadas clases={enLinea} onCerrar={() => setEnLinea([])} />
    </div>
  )
}

/** Aviso de una sola vez después de "Desfijar todas": las clases en línea que dejarán de serlo. */
export function AvisoDesfijadas({ clases, onCerrar }: { clases: readonly string[]; onCerrar: () => void }) {
  if (clases.length === 0) return null
  const texto =
    clases.length === 1
      ? `Al volver a ejecutar, ${clases[0]} dejará de ser en línea: el algoritmo la pondrá en un salón físico dentro del horario.`
      : `Al volver a ejecutar, estas clases dejarán de ser en línea: ${clases.join('; ')}. El algoritmo las pondrá en salones físicos dentro del horario.`
  return (
    <div className="flex flex-wrap items-start gap-2 text-xs text-amber-700 dark:text-amber-400" role="status">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
      <span className="flex-1">{texto}</span>
      <Button size="sm" variant="outline" className="h-6 text-foreground" onClick={onCerrar}>
        Entendido
      </Button>
    </div>
  )
}

/** Confirmación de "Limpiar horario": cuántas clases no fijas se quitan y cuántas fijas se quedan. */
export function ConfirmarLimpiarHorario({ resumen, onConfirmar, onCancelar }: { resumen: ResumenLimpiar; onConfirmar: () => void; onCancelar: () => void }) {
  const clases = resumen.quitadas === 1 ? '1 clase no fija' : `${resumen.quitadas} clases no fijas`
  const fijas = resumen.fijas === 0 ? 'No hay clases fijas.' : resumen.fijas === 1 ? 'La clase fija se queda.' : `Las ${resumen.fijas} clases fijas se quedan.`
  return (
    <Confirmacion titulo="¿Limpiar el horario?" confirmar="Limpiar horario" onConfirmar={onConfirmar} onCancelar={onCancelar}>
      <p>{`Se quitarán ${clases} de todo el horario (todos los grupos). ${fijas} Lo demás del proyecto no cambia.`}</p>
    </Confirmacion>
  )
}
