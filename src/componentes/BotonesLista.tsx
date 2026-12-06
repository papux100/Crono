// Botones Agregar y Quitar de la lista izquierda de las pantallas de datos (Profesores, Salones, Grupos):
// el mismo texto y los mismos íconos en todas, en una sola fila. El aria-label y el title dicen qué se
// agrega o se quita ("Agregar profesor"), para lectores de pantalla y para el humo.

import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface PropsAgregar {
  /** Qué se agrega, en singular: "profesor", "salón", "grupo". */
  que: string
  deshabilitado?: boolean
  onAgregar: () => void
}

export function BotonAgregar({ que, deshabilitado, onAgregar }: PropsAgregar) {
  return (
    <Button size="sm" variant="outline" aria-label={`Agregar ${que}`} title={`Agregar ${que}`} disabled={deshabilitado} onClick={onAgregar}>
      <Plus /> Agregar
    </Button>
  )
}

interface Props extends PropsAgregar {
  onQuitar: () => void
}

/** Agregar y Quitar en una fila; cada botón ocupa la mitad del ancho de la lista. */
export function BotonesLista({ que, deshabilitado, onAgregar, onQuitar }: Props) {
  return (
    <div className="flex w-full gap-1 *:flex-1">
      <BotonAgregar que={que} deshabilitado={deshabilitado} onAgregar={onAgregar} />
      <Button size="sm" variant="outline" aria-label={`Quitar ${que}`} title={`Quitar ${que}`} disabled={deshabilitado} onClick={onQuitar}>
        <Trash2 /> Quitar
      </Button>
    </div>
  )
}
