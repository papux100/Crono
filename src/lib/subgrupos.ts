// "Recalcular subgrupos" (pantallas Salones y Grupos y asignaciones), en funciones puras. No ejecuta
// el algoritmo: con los salones y alumnos actuales vuelve a aplicar la regla automática
// (`subgruposNecesarios` del modelo) a cada asignación, actualiza las que cambian y quita del horario
// sus clases no fijas. Las fijas no se tocan: se devuelven para avisar. Nunca se llama en automático.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import { subgruposNecesarios, type Asignacion, type Clase, type Componente, type Proyecto, type Subgrupos } from '../modelo/index.ts'

export interface DiferenciaSubgrupos {
  grupo: string
  materia: string
  componente: Componente
  actual: Subgrupos
  nuevo: Subgrupos
}

const esDe = (x: { grupo: string; materia: string; componente: Componente }, d: DiferenciaSubgrupos) =>
  x.grupo === d.grupo && x.materia === d.materia && x.componente === d.componente

export const claveDiferencia = (d: DiferenciaSubgrupos) => `${d.grupo}|${d.materia}|${d.componente}|${d.actual}>${d.nuevo}`

/**
 * Asignaciones donde la regla automática da otro número de subgrupos que el actual (ausente vale 1).
 * Se ignoran las que dan null (ni la mitad cabe): ningún valor ayuda, y la validación previa ya las
 * marca con `salonQueCumpla`.
 */
export function diferenciasSubgrupos(proyecto: Proyecto): DiferenciaSubgrupos[] {
  const grupos = new Map(proyecto.grupos.map((g) => [g.id, g]))
  const materias = new Map(proyecto.materias.map((m) => [m.id, m]))
  const diferencias: DiferenciaSubgrupos[] = []
  for (const a of proyecto.asignaciones) {
    const grupo = grupos.get(a.grupo)
    const materia = materias.get(a.materia)
    if (!grupo || !materia) continue
    const nuevo = subgruposNecesarios(materia, a.componente, grupo.alumnos, proyecto.salones)
    const actual = a.subgrupos ?? 1
    if (nuevo !== null && nuevo !== actual) diferencias.push({ grupo: a.grupo, materia: a.materia, componente: a.componente, actual, nuevo })
  }
  return diferencias
}

/**
 * Diferencias que no estaban al abrir el proyecto. El aviso sale solo si hay alguna: así el horario
 * publicado, que ya trae laboratorios con el grupo entero que no caben, no avisa al cargarlo.
 */
export function diferenciasNuevas(actual: Proyecto, alAbrir: Proyecto): DiferenciaSubgrupos[] {
  const previas = new Set(diferenciasSubgrupos(alAbrir).map(claveDiferencia))
  return diferenciasSubgrupos(actual).filter((d) => !previas.has(claveDiferencia(d)))
}

export interface ResultadoRecalculo {
  proyecto: Proyecto
  cambiadas: DiferenciaSubgrupos[]
  /** Clases no fijas quitadas del horario. */
  clasesQuitadas: number
  /** Clases fijas de las asignaciones cambiadas: se dejan como están y se avisa. */
  fijasAfectadas: Clase[]
}

/** Aplica `diferenciasSubgrupos`: cambia `subgrupos` (con 1 se borra el campo) y quita las clases no fijas. */
export function recalcularSubgrupos(proyecto: Proyecto): ResultadoRecalculo {
  const cambiadas = diferenciasSubgrupos(proyecto)
  const de = (x: { grupo: string; materia: string; componente: Componente }) => cambiadas.find((d) => esDe(x, d))
  const asignaciones = proyecto.asignaciones.map((a): Asignacion => {
    const d = de(a)
    if (!d) return a
    const { subgrupos: _anterior, ...resto } = a
    return d.nuevo === 2 ? { ...resto, subgrupos: 2 } : resto
  })
  const afectadas = proyecto.horario.filter((c) => de(c))
  const fijasAfectadas = afectadas.filter((c) => c.fija)
  return {
    proyecto: { ...proyecto, asignaciones, horario: proyecto.horario.filter((c) => c.fija || !de(c)) },
    cambiadas,
    clasesQuitadas: afectadas.length - fijasAfectadas.length,
    fijasAfectadas,
  }
}
