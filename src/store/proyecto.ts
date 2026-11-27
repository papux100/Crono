import { create } from 'zustand'
import { proyectoVacio, type Proyecto } from '@/modelo'

// Store con el proyecto completo. Usa la misma forma que el JSON guardado.
interface EstadoProyecto {
  proyecto: Proyecto
  /** Reemplaza el proyecto completo (al abrir o importar un JSON). */
  cargarProyecto: (proyecto: Proyecto) => void
  /** Aplica un cambio parcial sobre el proyecto. */
  actualizar: (cambio: (proyecto: Proyecto) => Proyecto) => void
  /** Vuelve a un proyecto vacío. */
  nuevoProyecto: () => void
}

export const useProyecto = create<EstadoProyecto>()((set) => ({
  proyecto: proyectoVacio(),
  cargarProyecto: (proyecto) => set({ proyecto }),
  actualizar: (cambio) => set((estado) => ({ proyecto: cambio(estado.proyecto) })),
  nuevoProyecto: () => set({ proyecto: proyectoVacio() }),
}))
