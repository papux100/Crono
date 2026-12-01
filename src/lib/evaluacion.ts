// Evaluación con detalle del proyecto actual, compartida por las pantallas. Se calcula una vez por
// proyecto y origen (el store cambia de objeto en cada edición, así que el caché por objeto basta).

import { useMemo } from 'react'
import { evaluarProyecto, type ResultadoAptitud } from '@/algoritmo/aptitud'
import { EXCLUIR_HORARIO_PUBLICADO, NOTA_HORARIO_PUBLICADO, esDura, type Regla } from '@/algoritmo/reglas'
import type { Proyecto } from '@/modelo'
import { useInterfaz, type Origen } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'

export interface Evaluacion {
  resultado: ResultadoAptitud
  /** Reglas fuera de los totales y por qué (null si no se excluye nada). */
  excluidas: readonly Regla[]
  nota: string | null
  /** Clases que participan en una violación dura que cuenta. */
  conChoque: Set<string>
}

const cache = new WeakMap<Proyecto, Map<Origen, Evaluacion>>()

export function excluidasPara(origen: Origen): readonly Regla[] {
  return origen === 'publicado' ? EXCLUIR_HORARIO_PUBLICADO : []
}

export function evaluacionDe(proyecto: Proyecto, origen: Origen): Evaluacion {
  let porOrigen = cache.get(proyecto)
  if (!porOrigen) {
    porOrigen = new Map()
    cache.set(proyecto, porOrigen)
  }
  let ev = porOrigen.get(origen)
  if (!ev) {
    const excluidas = excluidasPara(origen)
    const resultado = evaluarProyecto(proyecto, { detalle: true, excluir: excluidas })
    const conChoque = new Set<string>()
    for (const v of resultado.violaciones) {
      if (esDura(v.regla) && !excluidas.includes(v.regla)) for (const id of v.clases) conChoque.add(id)
    }
    ev = { resultado, excluidas, nota: excluidas.length ? NOTA_HORARIO_PUBLICADO : null, conChoque }
    porOrigen.set(origen, ev)
  }
  return ev
}

export function useEvaluacion(): Evaluacion {
  const proyecto = useProyecto((e) => e.proyecto)
  const origen = useInterfaz((e) => e.origen)
  return useMemo(() => evaluacionDe(proyecto, origen), [proyecto, origen])
}
