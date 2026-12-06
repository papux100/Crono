import type { LucideIcon } from 'lucide-react'
import { Ban, BookOpen, CalendarDays, ClipboardCheck, Cpu, DoorOpen, LayoutGrid, Settings, User, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useInterfaz, type Pantalla } from '@/store/interfaz'

interface Opcion {
  nombre: string
  icono: LucideIcon
  pantalla?: Pantalla
}

const SECCIONES: { titulo: string; opciones: Opcion[] }[] = [
  {
    titulo: 'Datos',
    opciones: [
      { nombre: 'Mapa curricular', icono: BookOpen, pantalla: 'mapa' },
      { nombre: 'Grupos y asignaciones', icono: Users, pantalla: 'grupos' },
      { nombre: 'Restricciones', icono: Ban, pantalla: 'restricciones' },
      { nombre: 'Profesores', icono: User, pantalla: 'profesores' },
      { nombre: 'Salones', icono: DoorOpen, pantalla: 'salones' },
      { nombre: 'Configuración', icono: Settings, pantalla: 'configuracion' },
    ],
  },
  {
    titulo: 'Resultados',
    opciones: [
      { nombre: 'Horarios', icono: CalendarDays, pantalla: 'horarios' },
      { nombre: 'Evaluación', icono: ClipboardCheck, pantalla: 'evaluacion' },
      { nombre: 'Vista general', icono: LayoutGrid },
    ],
  },
  { titulo: 'Algoritmo', opciones: [{ nombre: 'Ejecutar', icono: Cpu, pantalla: 'ejecutar' }] },
]

export function MenuLateral() {
  const actual = useInterfaz((e) => e.pantalla)
  const irA = useInterfaz((e) => e.irA)
  return (
    <nav className="flex w-full flex-col gap-4 overflow-y-auto border-r bg-muted/30 p-3" aria-label="Menú">
      {SECCIONES.map((seccion) => (
        <div key={seccion.titulo}>
          <div className="mb-1 px-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{seccion.titulo}</div>
          {seccion.opciones.map(({ nombre, icono: Icono, pantalla }) => (
            <button
              key={nombre}
              type="button"
              disabled={!pantalla}
              title={pantalla ? undefined : 'Próximamente'}
              onClick={() => pantalla && irA(pantalla)}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm lg:py-1.5',
                pantalla === actual ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                !pantalla && 'cursor-not-allowed opacity-50 hover:bg-transparent',
              )}
            >
              <Icono className="size-4 shrink-0" />
              <span className="truncate">{nombre}</span>
              {!pantalla && <span className="ml-auto text-[10px] text-muted-foreground">pronto</span>}
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
