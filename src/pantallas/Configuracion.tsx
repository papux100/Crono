// Pantalla Configuración. Por ahora solo la sección "Preferencias", que son del navegador y no del
// proyecto (`src/lib/preferencias.ts`): se guardan en localStorage, no marcan "(modificado)" y no las
// cambian Cargar ejemplo, Abrir ni Nuevo proyecto.

import { Monitor, Moon, Sun, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ADVERTENCIA_SIN_FIJAR, type Tema } from '@/lib/preferencias'
import { cn } from '@/lib/utils'
import { usePreferencias } from '@/store/preferencias'

const TEMAS: { tema: Tema; nombre: string; icono: LucideIcon }[] = [
  { tema: 'claro', nombre: 'Claro', icono: Sun },
  { tema: 'oscuro', nombre: 'Oscuro', icono: Moon },
  { tema: 'sistema', nombre: 'Igual que el sistema', icono: Monitor },
]

export function Configuracion() {
  const tema = usePreferencias((e) => e.tema)
  const setTema = usePreferencias((e) => e.setTema)
  const fijarAMano = usePreferencias((e) => e.fijarAMano)
  const setFijarAMano = usePreferencias((e) => e.setFijarAMano)

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Configuración</h1>

      <section className="space-y-4 rounded-md border p-4" aria-label="Preferencias">
        <div>
          <h2 className="text-base font-semibold">Preferencias</h2>
          <p className="text-sm text-muted-foreground">Se guardan en este navegador, no en el proyecto: no cambian al abrir otro archivo ni marcan "(modificado)".</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">Tema</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tema">
            {TEMAS.map(({ tema: t, nombre, icono: Icono }) => (
              <label
                key={t}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  tema === t && 'border-primary bg-accent',
                )}
              >
                <input type="radio" name="tema" value={t} className="sr-only" checked={tema === t} onChange={() => setTema(t)} />
                <Icono className="size-4" />
                {nombre}
              </label>
            ))}
          </div>
          {tema === 'sistema' && <p className="text-xs text-muted-foreground">Sigue el modo claro u oscuro del sistema y cambia cuando el sistema cambia.</p>}
        </fieldset>

        <div className="space-y-2">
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
          <p className="text-xs text-muted-foreground">
            {fijarAMano
              ? 'En Horarios, colocar, mover o cambiar el salón de una clase la deja fija: al volver a ejecutar con "respetar fijas", el algoritmo no la mueve.'
              : 'En Horarios, colocar, mover o cambiar el salón no cambia si la clase es fija o no; una clase colocada desde por asignar queda no fija.'}
          </p>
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
