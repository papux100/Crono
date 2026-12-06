// Store de las preferencias del navegador (ver `src/lib/preferencias.ts`). Independiente de
// `useProyecto` y `useInterfaz`: cargar un proyecto no lo toca.

import { create } from 'zustand'
import { aplicarTema, colorDeBarra, esOscuro, guardarPreferencias, leerPreferencias, type Preferencias, type Tema } from '@/lib/preferencias'

const almacen = () => (typeof localStorage === 'undefined' ? undefined : localStorage)
const consultaOscuro = () => (typeof window === 'undefined' || !window.matchMedia ? null : window.matchMedia('(prefers-color-scheme: dark)'))

interface EstadoPreferencias extends Preferencias {
  /** Lo que dice el sistema (`prefers-color-scheme`), para "Igual que el sistema". */
  sistemaOscuro: boolean
  setTema: (tema: Tema) => void
  setFijarAMano: (fijar: boolean) => void
  setSistemaOscuro: (oscuro: boolean) => void
}

const preferenciasDe = (e: Preferencias): Preferencias => ({ tema: e.tema, fijarAMano: e.fijarAMano })

export const usePreferencias = create<EstadoPreferencias>()((set, get) => ({
  ...leerPreferencias(almacen()),
  sistemaOscuro: consultaOscuro()?.matches ?? false,
  setTema: (tema) => {
    set({ tema })
    guardarPreferencias(almacen(), preferenciasDe(get()))
  },
  setFijarAMano: (fijarAMano) => {
    set({ fijarAMano })
    guardarPreferencias(almacen(), preferenciasDe(get()))
  },
  setSistemaOscuro: (sistemaOscuro) => set({ sistemaOscuro }),
}))

/** Si la app se ve en oscuro (tema elegido o el del sistema). */
export const useOscuro = () => usePreferencias((e) => esOscuro(e.tema, e.sistemaOscuro))

/**
 * En el navegador: aplica `.dark` al `<html>` y el color de la barra, y los mantiene al día cuando
 * cambia el tema elegido o el del sistema. El script de `index.html` ya puso `.dark` antes de pintar.
 */
export function iniciarPreferencias() {
  if (typeof document === 'undefined') return
  const aplicar = () => {
    const { tema, sistemaOscuro } = usePreferencias.getState()
    const oscuro = esOscuro(tema, sistemaOscuro)
    aplicarTema(document.documentElement, oscuro)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colorDeBarra(oscuro))
  }
  aplicar()
  usePreferencias.subscribe(aplicar)
  consultaOscuro()?.addEventListener('change', (e) => usePreferencias.getState().setSistemaOscuro(e.matches))
}
