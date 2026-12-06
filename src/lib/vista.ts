// Arma lo que muestra la cuadrícula para un grupo, un profesor o un salón: bloques con su texto y
// color, y las casillas sombreadas (restricciones obligatorias que aplican, `ocupado` y "prefiere no").

import type { BloqueCuadricula, SombraCuadricula } from '@/componentes/cuadricula/Cuadricula'
import { LETRA_COMPONENTE, letraSubgrupo, nombreClase } from '@/lib/formato'
import type { Proyecto, Restriccion } from '@/modelo'
import type { TipoVista } from '@/store/interfaz'
import { colorMateria } from './colores'
import { nombreCortoProfesor, nombreProfesor } from './profesores'

export interface Vista {
  bloques: BloqueCuadricula[]
  sombras: SombraCuadricula[]
  horas: number
  conChoque: number
}

function aplica(r: Restriccion, proyecto: Proyecto, tipo: TipoVista, id: string): boolean {
  const a = r.aplicaA
  if (a.tipo === 'todos') return true
  if (tipo === 'grupo') {
    const grupo = proyecto.grupos.find((g) => g.id === id)
    return (a.tipo === 'grupos' && a.ids.includes(id)) || (a.tipo === 'semestres' && !!grupo && a.ids.includes(grupo.semestre))
  }
  if (tipo === 'profesor') return a.tipo === 'profesores' && a.ids.includes(id)
  return a.tipo === 'salones' && a.ids.includes(id)
}

export function armarVista(proyecto: Proyecto, tipo: TipoVista, id: string | null, conChoque: ReadonlySet<string>): Vista {
  if (!id) return { bloques: [], sombras: [], horas: 0, conChoque: 0 }
  const indiceMateria = new Map(proyecto.materias.map((m, i) => [m.id, i]))
  const nombreMateria = new Map(proyecto.materias.map((m) => [m.id, m.nombre]))
  // En la tarjeta, solo el nombre ("Ana") o el id si no tiene; en el title, "P05 · Ana". Sin profesor no se muestra nada.
  const profesorCorto = (id: string | null) => id && nombreCortoProfesor(proyecto.profesores, id)
  const profesor = (id: string | null) => id && nombreProfesor(proyecto.profesores, id)

  const clases = proyecto.horario.filter((c) => (tipo === 'grupo' ? c.grupo : tipo === 'profesor' ? c.profesor : c.salon) === id)
  const bloques: BloqueCuadricula[] = clases.map((c) => {
    const materia = nombreMateria.get(c.materia) ?? c.materia
    const partes = (nombre: (id: string | null) => string | null) =>
      tipo === 'grupo' ? [c.salon, nombre(c.profesor)] : tipo === 'profesor' ? [c.grupo, c.salon] : [c.grupo, nombre(c.profesor)]
    return {
      id: c.id,
      dia: c.dia,
      inicio: c.hora,
      duracion: c.duracion,
      // Solo en la vista por grupo se parte la columna en subgrupos.
      carril: tipo === 'grupo' && c.subgrupo ? (c.subgrupo === 1 ? 'A' : 'B') : 'completo',
      color: colorMateria(indiceMateria.get(c.materia) ?? 0),
      titulo: materia,
      nombre: nombreClase(c.grupo, materia, c.componente, c.subgrupo),
      etiqueta: LETRA_COMPONENTE[c.componente],
      subgrupo: letraSubgrupo(c.subgrupo),
      detalle: partes(profesorCorto).filter(Boolean).join(' · '),
      detalleCompleto: partes(profesor).filter(Boolean).join(' · '),
      choque: conChoque.has(c.id),
      fija: c.fija,
    }
  })

  const sombras: SombraCuadricula[] = []
  for (const r of proyecto.restricciones) {
    if (r.tipo !== 'obligatoria' || !aplica(r, proyecto, tipo, id)) continue
    for (const dia of r.dias) for (let h = r.desde; h < r.hasta; h++) sombras.push({ dia, hora: h, tipo: 'restriccion', titulo: r.nombre })
  }
  if (tipo === 'profesor') {
    const p = proyecto.profesores.find((x) => x.id === id)
    for (const [dia, h] of p?.ocupado ?? []) sombras.push({ dia, hora: h, tipo: 'ocupado', titulo: 'No disponible' })
    for (const [dia, h] of p?.prefiereNo ?? []) sombras.push({ dia, hora: h, tipo: 'prefiereNo', titulo: 'Prefiere no' })
  }
  if (tipo === 'salon') {
    const s = proyecto.salones.find((x) => x.id === id)
    for (const [dia, h] of s?.ocupado ?? []) sombras.push({ dia, hora: h, tipo: 'ocupado', titulo: 'Ocupado por otro programa' })
  }

  return {
    bloques,
    sombras,
    horas: clases.reduce((s, c) => s + c.duracion, 0),
    conChoque: bloques.filter((b) => b.choque).length,
  }
}
