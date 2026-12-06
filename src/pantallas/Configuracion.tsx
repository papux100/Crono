// Pantalla Configuración. Por ahora solo preferencias, en dos secciones: Apariencia (tema) y Edición
// manual (fijar lo que se acomoda a mano). Son del navegador y no del proyecto (`src/lib/preferencias.ts`): se guardan en localStorage, no marcan "(modificado)" y no las
// cambian Cargar ejemplo, Abrir ni Nuevo proyecto.

import { Monitor, Moon, Sun, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Ayuda } from '@/componentes/Ayuda'
import { ADVERTENCIA_SIN_FIJAR, type Tema } from '@/lib/preferencias'
import { cn } from '@/lib/utils'
import { usePreferencias } from '@/store/preferencias'

const TEMAS: { tema: Tema; nombre: string; icono: LucideIcon; ayuda?: string }[] = [
  { tema: 'claro', nombre: 'Claro', icono: Sun },
  { tema: 'oscuro', nombre: 'Oscuro', icono: Moon },
  { tema: 'sistema', nombre: 'Igual que el sistema', icono: Monitor, ayuda: 'Sigue el modo claro u oscuro del sistema y cambia cuando el sistema cambia.' },
]

const AYUDA_PREFERENCIAS = 'Se guardan en este navegador, no en el proyecto: no cambian al abrir otro archivo ni marcan "(modificado)".'
const AYUDA_FIJAR = {
  activado: 'En Horarios, colocar, mover o cambiar el salón de una clase la deja fija: al volver a ejecutar con "respetar fijas", el algoritmo no la mueve.',
  apagado: 'En Horarios, colocar, mover o cambiar el salón no cambia si la clase es fija o no; una clase colocada desde por asignar queda no fija.',
}

export function Configuracion() {
  const tema = usePreferencias((e) => e.tema)
  const setTema = usePreferencias((e) => e.setTema)
  const fijarAMano = usePreferencias((e) => e.fijarAMano)
  const setFijarAMano = usePreferencias((e) => e.setFijarAMano)

  return (
    <div className="max-w-2xl space-y-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Configuración</h1>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          Preferencias de este navegador <Ayuda texto={AYUDA_PREFERENCIAS} />
        </p>
      </div>

      <section className="space-y-4 rounded-md border p-4" aria-label="Apariencia">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Apariencia</h2>
          <p className="text-sm text-muted-foreground">Cómo se ve CRONO: colores claros u oscuros en todas las pantallas.</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">Tema</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tema">
            {TEMAS.map(({ tema: t, nombre, icono: Icono, ayuda }) => (
              <div key={t} className="flex items-center gap-1">
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                    tema === t && 'border-primary bg-accent',
                  )}
                >
                  <input type="radio" name="tema" value={t} className="sr-only" checked={tema === t} onChange={() => setTema(t)} />
                  <Icono className="size-4" />
                  {nombre}
                </label>
                {ayuda && <Ayuda texto={ayuda} />}
              </div>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="space-y-4 rounded-md border p-4" aria-label="Edición manual">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Edición manual</h2>
          <p className="text-sm text-muted-foreground">Qué pasa con las clases que colocas, mueves o cambias de salón a mano en Horarios.</p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={fijarAMano}
              onClick={() => setFijarAMano(!fijarAMano)}
              className="flex items-center gap-2 text-sm font-medium"
            >
              <span className={cn('relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors', fijarAMano ? 'bg-primary' : 'bg-input')}>
                <span className={cn('absolute top-0.5 size-4 rounded-full bg-background shadow transition-transform', fijarAMano ? 'translate-x-4' : 'translate-x-0.5')} />
              </span>
              Fijar lo que acomodo a mano
            </button>
            <Ayuda texto={fijarAMano ? AYUDA_FIJAR.activado : AYUDA_FIJAR.apagado} />
          </div>
          {!fijarAMano && (
            <Alert className="border-amber-500/50 text-amber-700 dark:text-amber-400">
              <TriangleAlert />
              <AlertTitle>Lo que acomodes a mano no queda fijo</AlertTitle>
              <AlertDescription className="text-amber-700 dark:text-amber-400">{ADVERTENCIA_SIN_FIJAR}</AlertDescription>
            </Alert>
          )}
        </div>
      </section>
    </div>
  )
}
