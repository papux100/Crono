// Búsqueda local del memético (adaptada de Jat y Yang, 2008). Es lamarckiana: cambia al individuo.
//
// LS1, en dos fases y con un tope de `pasosBusquedaLocal` movimientos evaluados:
// - Duras: recorre en orden aleatorio los bloques con choques estimados. Para cada uno prueba N1,
//   luego N2 y luego N3, y acepta el primer movimiento que baje las duras.
// - Blandas: recorre todos los bloques y acepta el primer movimiento que mejore sin subir las duras
//   (con 0 duras: baja las blandas sin crear duras).
// Los vecindarios se muestrean: N1 recorre todo el dominio del bloque con la ocupación (sin evaluar)
// y prueba los 8 lugares de menor costo estimado que no empeoran sus choques ("mover a lugares
// libres"); N2 y N3 prueban hasta 4 compañeros, la mitad de las veces del mismo grupo.
//
// LS2: toma al azar el 20% de las casillas de día y hora, elige la más penalizada (choques estimados
// primero, luego blandas estimadas de sus bloques), mueve cada bloque de esa casilla a su mejor lugar
// entre 5 candidatos y conserva los cambios solo si en conjunto mejoran.
//
// Toda aceptación se decide con la función de aptitud completa (`evaluarIndividuo`).

import type { Azar } from './azar.ts'
import { crearCambio, deshacer, moverN1, moverN2, moverN3, type Cambio } from './operadores.ts'
import {
  clonar,
  comparar,
  copiarEn,
  costoBlando,
  costoDuro,
  costoDuroActual,
  crearOcupacion,
  evaluarIndividuo,
  llenarOcupacion,
  marcar,
  moverGen,
  type Individuo,
  type Ocupacion,
  type Problema,
} from './representacion.ts'

const CANDIDATOS_N1 = 8
const CANDIDATOS_N2 = 4
const CANDIDATOS_N3 = 4
const FRACCION_LS2 = 0.2
const CANDIDATOS_LS2 = 5
const PESO_DURO_LS2 = 1000

interface Memoria {
  oc: Ocupacion
  cambio: Cambio
  candD: Int32Array
  candH: Int32Array
  candS: Int32Array
  puntaje: Float64Array
}

const memorias = new WeakMap<Problema, Memoria>()

function memoria(pr: Problema): Memoria {
  let m = memorias.get(pr)
  if (!m) {
    m = {
      oc: crearOcupacion(pr),
      cambio: crearCambio(),
      candD: new Int32Array(CANDIDATOS_N1),
      candH: new Int32Array(CANDIDATOS_N1),
      candS: new Int32Array(CANDIDATOS_N1),
      puntaje: new Float64Array(CANDIDATOS_N1),
    }
    memorias.set(pr, m)
  }
  return m
}

/** Aplica LS1 y luego LS2. El individuo debe venir evaluado. Devuelve los movimientos evaluados. */
export function busquedaLocal(pr: Problema, ind: Individuo, azar: Azar): number {
  const m = memoria(pr)
  llenarOcupacion(pr, m.oc, ind)
  return ls1(pr, ind, azar, m) + ls2(pr, ind, azar, m)
}

/**
 * Recorre todo el dominio del gen y se queda con hasta `CANDIDATOS_N1` lugares cuyo costo duro
 * estimado no pase de `tope`: los de menor costo estimado (duro y luego blando), con desempate al
 * azar. Devuelve cuántos encontró (en m.candD, candH y candS, del mejor al peor).
 */
function lugaresN1(pr: Problema, m: Memoria, ind: Individuo, i: number, tope: number, azar: Azar): number {
  const gen = pr.genes[i]
  const { oc } = m
  const d0 = ind.dia[i]
  const h0 = ind.hora[i]
  const s0 = ind.salon[i]
  marcar(pr, oc, i, d0, h0, s0, -1)
  // Selección parcial: los CANDIDATOS_N1 de menor puntaje, ordenados.
  const punt = m.puntaje
  let n = 0
  for (const d of pr.dias) {
    for (let h = pr.horaInicio; h + gen.duracion <= pr.horaFin; h++) {
      for (const s of gen.salones) {
        if (d === d0 && h === h0 && s === s0) continue
        const duro = costoDuro(pr, oc, i, d, h, s)
        if (duro > tope) continue
        const p = duro * PESO_DURO_LS2 + costoBlando(pr, oc, i, d, h, s) + azar.numero()
        if (n === CANDIDATOS_N1 && p >= punt[n - 1]) continue
        let k = n < CANDIDATOS_N1 ? n++ : n - 1
        while (k > 0 && punt[k - 1] > p) {
          punt[k] = punt[k - 1]
          m.candD[k] = m.candD[k - 1]
          m.candH[k] = m.candH[k - 1]
          m.candS[k] = m.candS[k - 1]
          k--
        }
        punt[k] = p
        m.candD[k] = d
        m.candH[k] = h
        m.candS[k] = s
      }
    }
  }
  marcar(pr, oc, i, d0, h0, s0, 1)
  return n
}

function ls1(pr: Problema, ind: Individuo, azar: Azar, m: Memoria): number {
  const max = pr.parametros.pasosBusquedaLocal
  const { oc, cambio } = m
  const { movibles } = pr
  let pasos = 0
  let duras = ind.duras
  let blandas = ind.blandas

  /** Evalúa el movimiento ya aplicado; lo conserva si mejora según la fase, o lo deshace. */
  const probar = (soloDuras: boolean): boolean => {
    evaluarIndividuo(pr, ind)
    pasos++
    const mejora = soloDuras ? ind.duras < duras : ind.duras < duras || (ind.duras === duras && ind.blandas < blandas)
    if (mejora) {
      duras = ind.duras
      blandas = ind.blandas
      return true
    }
    deshacer(pr, oc, ind, cambio)
    ind.duras = duras
    ind.blandas = blandas
    return false
  }

  /** Compañero para N2 o N3: la mitad de las veces del mismo grupo (arregla choques de grupo). */
  const companero = (i: number): number => {
    const delGrupo = pr.genesPorGrupo[pr.genes[i].grupo]
    const lista = delGrupo.length > 1 && azar.numero() < 0.5 ? delGrupo : movibles
    return lista[azar.entero(lista.length)]
  }

  /** Prueba N1, N2 y N3 sobre el gen i; true si aceptó un movimiento. */
  const intentar = (i: number, soloDuras: boolean): boolean => {
    const actual = costoDuroActual(pr, oc, ind, i)
    const tope = soloDuras ? actual - 1 : actual
    const n = tope < 0 ? 0 : lugaresN1(pr, m, ind, i, tope, azar)
    for (let k = 0; k < n && pasos < max; k++) {
      moverN1(pr, oc, ind, i, m.candD[k], m.candH[k], m.candS[k], cambio)
      if (probar(soloDuras)) return true
    }
    for (let k = 0; k < CANDIDATOS_N2 && pasos < max; k++) {
      if (moverN2(pr, oc, ind, i, companero(i), cambio) && probar(soloDuras)) return true
    }
    for (let k = 0; k < CANDIDATOS_N3 && pasos < max; k++) {
      if (moverN3(pr, oc, ind, i, companero(i), companero(i), cambio) && probar(soloDuras)) return true
    }
    return false
  }

  // Fase 1: duras.
  while (duras > 0 && pasos < max) {
    const conChoque: number[] = []
    for (const i of movibles) if (costoDuroActual(pr, oc, ind, i) > 0) conChoque.push(i)
    if (conChoque.length === 0) break
    azar.barajar(conChoque)
    let mejoro = false
    for (const i of conChoque) {
      if (pasos >= max) break
      if (intentar(i, true)) {
        mejoro = true
        break
      }
    }
    if (!mejoro) break
  }

  // Fase 2: blandas sin subir las duras.
  const orden = Array.from(movibles)
  let mejoro = true
  while (mejoro && pasos < max) {
    mejoro = false
    azar.barajar(orden)
    for (const i of orden) {
      if (pasos >= max) break
      if (intentar(i, false)) mejoro = true
    }
  }
  return pasos
}

function ls2(pr: Problema, ind: Individuo, azar: Azar, m: Memoria): number {
  const { oc } = m
  const { movibles, genes } = pr
  const horasDia = pr.horaFin - pr.horaInicio
  const nCasillas = pr.dias.length * horasDia
  if (nCasillas <= 0 || movibles.length === 0) return 0

  // Penalización estimada de cada bloque en su lugar.
  const penal = new Float64Array(genes.length)
  for (const i of movibles) {
    const d = ind.dia[i]
    const h = ind.hora[i]
    const s = ind.salon[i]
    marcar(pr, oc, i, d, h, s, -1)
    penal[i] = PESO_DURO_LS2 * costoDuro(pr, oc, i, d, h, s) + costoBlando(pr, oc, i, d, h, s)
    marcar(pr, oc, i, d, h, s, 1)
  }

  // Muestra del 20% de las casillas; se queda con la más penalizada.
  const muestra = Math.max(1, Math.round(nCasillas * FRACCION_LS2))
  let mejorD = -1
  let mejorH = -1
  let mejorPenal = 0
  for (let k = 0; k < muestra; k++) {
    const casilla = azar.entero(nCasillas)
    const d = pr.dias[Math.floor(casilla / horasDia)]
    const h = pr.horaInicio + (casilla % horasDia)
    let total = 0
    for (const i of movibles) {
      if (ind.dia[i] === d && ind.hora[i] <= h && h < ind.hora[i] + genes[i].duracion) total += penal[i]
    }
    if (total > mejorPenal) {
      mejorPenal = total
      mejorD = d
      mejorH = h
    }
  }
  if (mejorD < 0) return 0

  const enCasilla = Array.from(movibles).filter(
    (i) => ind.dia[i] === mejorD && ind.hora[i] <= mejorH && mejorH < ind.hora[i] + genes[i].duracion,
  )
  const original = clonar(ind)
  let pasos = 0
  for (const i of enCasilla) {
    // Mejor de unos cuantos lugares para este bloque (sin contar quedarse donde está).
    const horas = pr.horaFin - pr.horaInicio - genes[i].duracion + 1
    if (horas <= 0) continue
    const d0 = ind.dia[i]
    const h0 = ind.hora[i]
    const s0 = ind.salon[i]
    let mejorD = -1
    let mejorHora = -1
    let mejorS = -1
    let mejorDuras = Infinity
    let mejorBlandas = Infinity
    for (let k = 0; k < CANDIDATOS_LS2; k++) {
      const d = pr.dias[azar.entero(pr.dias.length)]
      const h = pr.horaInicio + azar.entero(horas)
      const s = genes[i].salones[azar.entero(genes[i].salones.length)]
      moverGen(pr, oc, ind, i, d, h, s)
      evaluarIndividuo(pr, ind)
      pasos++
      if (ind.duras < mejorDuras || (ind.duras === mejorDuras && ind.blandas < mejorBlandas)) {
        mejorD = d
        mejorHora = h
        mejorS = s
        mejorDuras = ind.duras
        mejorBlandas = ind.blandas
      }
      moverGen(pr, oc, ind, i, d0, h0, s0)
    }
    moverGen(pr, oc, ind, i, mejorD, mejorHora, mejorS)
    ind.duras = mejorDuras
    ind.blandas = mejorBlandas
  }
  if (comparar(ind, original) >= 0) {
    copiarEn(ind, original)
    llenarOcupacion(pr, oc, ind)
  }
  return pasos
}
