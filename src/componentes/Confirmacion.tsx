// Recuadro de confirmación dentro de la pantalla (para quitar profesores, salones o grupos): título,
// el detalle de lo que pasará y los botones Confirmar y Cancelar.

import type { ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

interface Props {
  titulo: string
  children: ReactNode
  /** Texto del botón que confirma, p. ej. "Quitar P03". */
  confirmar: string
  onConfirmar: () => void
  onCancelar: () => void
  /** Desactiva el botón de confirmar (p. ej. mientras corre el algoritmo o falta elegir algo). */
  deshabilitado?: boolean
}

export function Confirmacion({ titulo, children, confirmar, onConfirmar, onCancelar, deshabilitado }: Props) {
  return (
    <Alert variant="destructive" role="alertdialog" aria-label={titulo}>
      <TriangleAlert />
      <AlertTitle>{titulo}</AlertTitle>
      <AlertDescription className="space-y-2 text-foreground">
        {children}
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="destructive" disabled={deshabilitado} onClick={onConfirmar}>
            {confirmar}
          </Button>
          <Button size="sm" variant="outline" onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  )
}
