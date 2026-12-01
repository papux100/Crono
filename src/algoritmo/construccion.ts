// Población inicial heurística (De Werra, 1985: primero lo más restringido).
//
// 1. Orden: primero los genes con menos lugares válidos (días y horas donde ni el grupo ni el
//    profesor están bloqueados, por el número de salones de su dominio). En empate, los más largos y
//    luego los de grupos más grandes. Un poco de ruido hace que cada individuo use otro orden.
// 2. Colocación: cada gen revisa todo su dominio con la ocupación de lo ya colocado, se queda con los
//    lugares de menor costo duro estimado y elige al azar entre los 3 de menor costo blando estimado.

import type { Azar } from './azar.ts'
import { N_DIAS, rango, type Indice } from './indice.ts'
import {
  costoBlando,
  costoDuro,
  crearOcupacion,
  individuoVacio,
  marcar,
  moverGen,
  type Individuo,
  type Problema,
} from './representacion.ts'

const ENTRE_LOS_MEJORES = 3
const RUIDO_ORDEN = 0.3

/** Lugares (día y hora) donde el gen no choca con bloqueos fijos del grupo o del profesor. */
function lugaresLibres(pr: Problema, ix: Indice, i: number): number {
  const gen = pr.genes[i]
  let total = 0
  for (const d of pr.dias) {
    let bloqueo = ix.grupoBloqueado[gen.grupo * N_DIAS + d]
    if (gen.profesor >= 0) bloqueo |= pr.profBloqueado[gen.profesor * N_DIAS + d]
    for (let h = pr.horaInicio; h + gen.duracion <= pr.horaFin; h++) {
      if ((rango(h, h + gen.duracion) & bloqueo) === 0) total++
    }
  }
  return total
}

const dificultades = new WeakMap<Problema, Float64Array>()

/** Dificultad de cada gen: menos es más restringido. Se calcula una vez por problema. */
function dificultad(pr: Problema): Float64Array {
  let dif = dificultades.get(pr)
  if (!dif) {
    dif = new Float64Array(pr.genes.length)
    for (const i of pr.movibles) dif[i] = lugaresLibres(pr, pr.ix, i) * pr.genes[i].salones.length
    dificultades.set(pr, dif)
  }
  return dif
}

export function construir(pr: Problema, azar: Azar): Individuo {
  const ind = individuoVacio(pr)
  const oc = crearOcupacion(pr)
  pr.genes.forEach((gen, i) => {
    if (gen.fija) marcar(pr, oc, i, ind.dia[i], ind.hora[i], ind.salon[i], 1)
  })

  const dif = dificultad(pr)
  const clave = new Float64Array(pr.genes.length)
  for (const i of pr.movibles) clave[i] = dif[i] * (1 + RUIDO_ORDEN * azar.numero())
  const orden = Array.from(pr.movibles).sort((a, b) => {
    const ga = pr.genes[a]
    const gb = pr.genes[b]
    return (
      clave[a] - clave[b] ||
      gb.duracion - ga.duracion ||
      pr.ix.grupoAlumnos[gb.grupo] - pr.ix.grupoAlumnos[ga.grupo] ||
      a - b
    )
  })

  // Candidatos de un gen: [día, hora, salón, costo blando] de los de menor costo duro.
  const candD: number[] = []
  const candH: number[] = []
  const candS: number[] = []
  const candB: number[] = []
  for (const i of orden) {
    const gen = pr.genes[i]
    let mejorDuro = Infinity
    candD.length = candH.length = candS.length = candB.length = 0
    for (const d of pr.dias) {
      for (let h = pr.horaInicio; h + gen.duracion <= pr.horaFin; h++) {
        for (const s of gen.salones) {
          const duro = costoDuro(pr, oc, i, d, h, s)
          if (duro > mejorDuro) continue
          if (duro < mejorDuro) {
            mejorDuro = duro
            candD.length = candH.length = candS.length = candB.length = 0
          }
          candD.push(d)
          candH.push(h)
          candS.push(s)
          candB.push(costoBlando(pr, oc, i, d, h, s))
        }
      }
    }
    // Sin lugar (el bloque no cabe en el horario): se queda en la posición inicial.
    if (candB.length === 0) {
      marcar(pr, oc, i, ind.dia[i], ind.hora[i], ind.salon[i], 1)
      continue
    }
    // Elige al azar entre los de menor costo blando.
    const indices = candB.map((_, k) => k)
    azar.barajar(indices)
    indices.sort((a, b) => candB[a] - candB[b])
    const k = indices[azar.entero(Math.min(ENTRE_LOS_MEJORES, indices.length))]
    // El gen todavía no está en la ocupación: se coloca y se suma.
    moverGen(pr, null, ind, i, candD[k], candH[k], candS[k])
    marcar(pr, oc, i, candD[k], candH[k], candS[k], 1)
  }
  return ind
}
