// Ícono de ayuda (ⓘ) junto a un título o un campo: muestra una explicación en un tooltip al pasar el
// mouse, con el foco del teclado y al tocarlo en pantallas táctiles. Para lo que explica cómo funciona
// algo; los avisos y estados se quedan visibles en la pantalla.

import { useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export function Ayuda({ texto, className, lado = 'top' }: { texto: string; className?: string; lado?: 'top' | 'right' | 'bottom' | 'left' }) {
  // Controlado para poder abrirlo con un toque: Radix lo abre con hover y foco, pero en táctil no hay
  // hover y su disparador lo cierra al hacer clic. Tocar fuera lo cierra (lo hace Radix).
  const [abierto, setAbierto] = useState(false)
  // Con mouse o teclado, el clic lo deja abierto (ya lo abrió el hover o el foco); con un toque, lo abre o lo cierra.
  const puntero = useRef<string>('')
  return (
    <Tooltip open={abierto} onOpenChange={setAbierto}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Ayuda: ${texto}`}
          className={cn(
            'inline-flex size-4 shrink-0 cursor-help items-center justify-center rounded-full align-middle text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            className,
          )}
          onPointerDown={(e) => {
            puntero.current = e.pointerType
            // Radix lo cierra al presionar el disparador.
            e.preventDefault()
          }}
          onClick={(e) => {
            e.preventDefault()
            setAbierto((x) => (puntero.current === 'touch' ? !x : true))
            puntero.current = ''
          }}
        >
          <Info className="size-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side={lado} sideOffset={4} className="max-w-xs text-left text-pretty">
        {texto}
      </TooltipContent>
    </Tooltip>
  )
}
