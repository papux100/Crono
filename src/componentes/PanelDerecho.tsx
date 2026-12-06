import { useState } from 'react'
import { Cpu, Lock, LockOpen, TriangleAlert, X } from 'lucide-react'
import { Ayuda } from '@/componentes/Ayuda'
import { esDura } from '@/algoritmo/reglas'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useEvaluacion } from '@/lib/evaluacion'
import { avisoAlDesfijar, fijarClases, textoAvisoDesfijar } from '@/lib/fijas'
import { NOMBRE_COMPONENTE, NOMBRE_DIA, letraSubgrupo, nombreClase, numero, rangoHoras } from '@/lib/formato'
import { alumnosPorBloque } from '@/modelo'
import { useInterfaz, type PestanaPanel } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'
import { conNombresDeProfesor, nombreProfesor } from '@/lib/profesores'
import { AcomodarClase, PorAsignar, ZonaRegresar } from '@/pantallas/Acomodo'
import { PanelGrupos } from '@/pantallas/Grupos'
import { PanelMapa } from '@/pantallas/MapaCurricular'
import { PanelRestricciones } from '@/pantallas/Restricciones'
import { PanelSalones } from '@/pantallas/Salones'

export function PanelDerecho() {
  const pestana = useInterfaz((e) => e.pestana)
  const setPestana = useInterfaz((e) => e.setPestana)
  const setPanelAbierto = useInterfaz((e) => e.setPanelAbierto)
  return (
    <aside className="flex min-h-0 flex-1 flex-col border-l bg-background" aria-label="Panel">
      <Tabs value={pestana} onValueChange={(v) => setPestana(v as PestanaPanel)} className="flex min-h-0 flex-1 flex-col gap-0">
        <div className="m-2 flex items-center gap-1">
          <TabsList className="grid w-auto flex-1 grid-cols-2">
            <TabsTrigger value="detalles">Detalles</TabsTrigger>
            <TabsTrigger value="algoritmo">Algoritmo</TabsTrigger>
          </TabsList>
          {/* Solo cuando el panel es un cajón (debajo de xl). */}
          <Button size="icon" variant="ghost" className="size-8 xl:hidden" aria-label="Cerrar panel" onClick={() => setPanelAbierto(false)}>
            <X />
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          <TabsContent value="detalles" className="px-4 pb-4">
            <ContenidoDetalles />
          </TabsContent>
          <TabsContent value="algoritmo" className="px-4 pb-4">
            <Algoritmo />
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </aside>
  )
}

/**
 * Lo que muestra la pestaña Detalles según la pantalla: los formularios de Mapa curricular, Grupos,
 * Salones y Restricciones, o la clase seleccionada. En Horarios, sin clase seleccionada, los bloques por
 * asignar; ahí se puede soltar una clase para regresarla.
 */
function ContenidoDetalles() {
  const pantalla = useInterfaz((e) => e.pantalla)
  if (pantalla === 'mapa') return <PanelMapa />
  if (pantalla === 'grupos') return <PanelGrupos />
  if (pantalla === 'salones') return <PanelSalones />
  if (pantalla === 'restricciones') return <PanelRestricciones />
  if (pantalla === 'horarios') {
    return (
      <ZonaRegresar>
        <Detalles acomodar />
      </ZonaRegresar>
    )
  }
  return <Detalles />
}

function Fila({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{etiqueta}</span>
      <span className="text-right">{children}</span>
    </div>
  )
}

function Detalles({ acomodar = false }: { acomodar?: boolean }) {
  const id = useInterfaz((e) => e.claseSeleccionada)
  const proyecto = useProyecto((e) => e.proyecto)
  const actualizar = useProyecto((e) => e.actualizar)
  const corriendo = useInterfaz((e) => e.corrida.estado === 'corriendo' || e.corrida.estado === 'cancelando')
  const { resultado, excluidas } = useEvaluacion()
  const clase = id ? proyecto.horario.find((c) => c.id === id) : undefined
  if (!clase) {
    if (acomodar) return <PorAsignar />
    return <p className="pt-2 text-sm text-muted-foreground">Haz clic en un bloque de la cuadrícula para ver sus detalles.</p>
  }
  const materia = proyecto.materias.find((m) => m.id === clase.materia)
  const grupo = proyecto.grupos.find((g) => g.id === clase.grupo)
  const salon = proyecto.salones.find((s) => s.id === clase.salon)
  const asignacion = proyecto.asignaciones.find(
    (a) => a.grupo === clase.grupo && a.materia === clase.materia && a.componente === clase.componente,
  )
  const alumnos = grupo ? alumnosPorBloque(grupo.alumnos, clase.subgrupo ? 2 : 1) : null
  // Las blandas con peso 0 (p. ej. cambio de edificio, por definir) están desactivadas: no se muestran.
  const violaciones = resultado.violaciones.filter(
    (v) => v.clases.includes(clase.id) && (esDura(v.regla) || v.penalizacion !== 0),
  )

  return (
    <div className="space-y-4 pt-2">
      <div>
        <h3 className="font-semibold leading-tight">
          {nombreClase(clase.grupo, materia?.nombre ?? clase.materia, clase.componente, clase.subgrupo)}
        </h3>
        <div className="mt-1 flex flex-wrap gap-1">
          <Badge variant="secondary">{NOMBRE_COMPONENTE[clase.componente]}</Badge>
          {clase.subgrupo && <Badge variant="outline">Subgrupo {letraSubgrupo(clase.subgrupo)}</Badge>}
          {clase.fija && (
            <Badge variant="outline">
              <Lock /> Fija
            </Badge>
          )}
        </div>
      </div>
      <FijarClase
        key={clase.id}
        fija={clase.fija}
        aviso={avisoAlDesfijar(proyecto, clase)}
        deshabilitado={corriendo}
        onCambiar={(fija) => actualizar((p) => fijarClases(p, [clase.id], fija))}
      />
      {acomodar && <AcomodarClase clase={clase} />}
      <div>
        <Fila etiqueta="Grupo">
          {clase.grupo}
          {alumnos !== null && <span className="text-muted-foreground"> · {alumnos} alumnos</span>}
        </Fila>
        <Fila etiqueta="Profesor">{clase.profesor ? nombreProfesor(proyecto.profesores, clase.profesor) : <span className="text-muted-foreground">sin asignar</span>}</Fila>
        <Fila etiqueta="Salón">
          {clase.salon}
          {salon && !salon.virtual && (
            <span className="text-muted-foreground">
              {' '}
              · {salon.capacidad} lugares{salon.computadoras ? ' · cómputo' : ''}
            </span>
          )}
          {salon?.virtual && <span className="text-muted-foreground"> · en línea</span>}
        </Fila>
        <Fila etiqueta="Día">{NOMBRE_DIA[clase.dia]}</Fila>
        <Fila etiqueta="Hora">{rangoHoras(clase.hora, clase.duracion)}</Fila>
        {materia && (
          <Fila etiqueta="Horas del componente">
            {materia[clase.componente === 'HC' ? 'hc' : clase.componente === 'HL' ? 'hl' : 'ht']} h por semana
            {asignacion?.subgrupos === 2 ? ' por subgrupo' : ''}
          </Fila>
        )}
      </div>
      <div>
        <h4 className="mb-1 text-sm font-medium">Violaciones en que participa</h4>
        {violaciones.length === 0 && <p className="text-sm text-muted-foreground">Ninguna.</p>}
        <ul className="space-y-2">
          {violaciones.map((v, i) => {
            const fuera = excluidas.includes(v.regla)
            return (
              <li key={i} className={fuera ? 'text-sm opacity-60' : 'text-sm'}>
                <Badge variant={esDura(v.regla) && !fuera ? 'destructive' : 'outline'} className="mr-1">
                  {esDura(v.regla) ? 'dura' : `+${numero(v.penalizacion)}`}
                </Badge>
                {conNombresDeProfesor(v.mensaje, proyecto.profesores)}
                {fuera && <span className="text-muted-foreground"> (excluida)</span>}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

/**
 * Botón Fijar o Desfijar de la clase seleccionada. Si se desfija aquí una clase en salón virtual o fuera
 * del horario, avisa qué hará el algoritmo (no lo bloquea). El aviso se va al volver a fijarla o al
 * elegir otra clase (el componente lleva `key` de la clase).
 */
function FijarClase({
  fija,
  aviso,
  deshabilitado,
  onCambiar,
}: {
  fija: boolean
  /** `avisoAlDesfijar` de la clase, fija o no. */
  aviso: ReturnType<typeof avisoAlDesfijar>
  deshabilitado: boolean
  onCambiar: (fija: boolean) => void
}) {
  const [desfijadaAqui, setDesfijadaAqui] = useState(false)
  return (
    <FijarClaseVista
      fija={fija}
      aviso={!fija && desfijadaAqui ? aviso : null}
      deshabilitado={deshabilitado}
      onCambiar={(nueva) => {
        setDesfijadaAqui(!nueva)
        onCambiar(nueva)
      }}
    />
  )
}

/** Vista sin estado (para el humo): `aviso` no nulo se muestra tal cual. */
export function FijarClaseVista({
  fija,
  aviso,
  deshabilitado,
  onCambiar,
}: {
  fija: boolean
  aviso: ReturnType<typeof avisoAlDesfijar>
  deshabilitado: boolean
  onCambiar: (fija: boolean) => void
}) {
  return (
    <div className="space-y-2 rounded-md border p-2.5 text-sm">
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" className="flex-1" disabled={deshabilitado} onClick={() => onCambiar(!fija)}>
          {fija ? <LockOpen /> : <Lock />} {fija ? 'Desfijar' : 'Fijar'}
        </Button>
        <Ayuda
          texto={
            fija
              ? 'Fija: al volver a ejecutar con "respetar fijas", el algoritmo no la mueve.'
              : 'Al volver a ejecutar, lo no fijo se acomoda desde cero. Fíjala para que se quede en este día, hora y salón.'
          }
        />
      </div>
      {aviso && (
        <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400" role="status">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>{textoAvisoDesfijar(aviso)}</span>
        </p>
      )}
    </div>
  )
}

function Algoritmo() {
  const algoritmo = useProyecto((e) => e.proyecto.configuracion.algoritmo)
  const corrida = useInterfaz((e) => e.corrida)
  const irA = useInterfaz((e) => e.irA)
  const ultimo = corrida.ultimo
  return (
    <div className="space-y-4 pt-2">
      <div>
        <Fila etiqueta="Tipo">{algoritmo.tipo === 'memetico' ? 'Memético' : 'Genético (sin búsqueda local)'}</Fila>
        <Fila etiqueta="Población">{algoritmo.poblacion}</Fila>
        <Fila etiqueta="Generaciones">{algoritmo.generaciones}</Fila>
        <Fila etiqueta="Cruza / mutación">
          {algoritmo.cruza} / {algoritmo.mutacion}
        </Fila>
        <Fila etiqueta="Búsqueda local">
          {algoritmo.tipo === 'memetico' ? `${algoritmo.busquedaLocal * 100}% de los hijos, ${algoritmo.pasosBusquedaLocal} pasos` : 'no'}
        </Fila>
        <Fila etiqueta="Paro sin mejora">{algoritmo.paroSinMejora} generaciones</Fila>
        <Fila etiqueta="Semilla">{algoritmo.semilla ?? 'aleatoria'}</Fila>
      </div>
      {ultimo && (
        <div>
          <h4 className="mb-1 text-sm font-medium">
            {corrida.estado === 'corriendo' ? 'Corriendo' : corrida.estado === 'cancelando' ? 'Cancelando' : 'Última corrida'}
          </h4>
          <Fila etiqueta="Generación">{ultimo.generacion}</Fila>
          <Fila etiqueta="Mejor">
            {ultimo.mejor.duras} duras · {numero(ultimo.mejor.blandas)} blandas
          </Fila>
          <Fila etiqueta="Tiempo">{numero(ultimo.ms / 1000, 1)} s</Fila>
        </div>
      )}
      <Button variant="outline" size="sm" className="w-full" onClick={() => irA('ejecutar')}>
        <Cpu /> Ir a Ejecutar
      </Button>
    </div>
  )
}
