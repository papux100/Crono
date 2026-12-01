// Operadores genéticos y vecindarios (docs/contexto.md, sección 5).
//
// - Selección por torneo de tamaño 2.
// - Cruza por grupo: el hijo copia todos los genes de cada grupo de uno de los dos padres.
// - Vecindarios, usados por la mutación y por la búsqueda local:
//   N1: mover un bloque a otro día, hora o salón de su dominio.
//   N2: intercambiar día y hora de dos bloques (cada uno conserva su salón).
//   N3: rotar día y hora entre tres bloques (a toma el lugar de b, b el de c y c el de a).
// Ningún operador toca las clases fijas. Un movimiento que saca un bloque del horario se rechaza.

import type { Azar } from './azar.ts'
import { clonar, comparar, horaValida, moverGen, type Individuo, type Ocupacion, type Problema } from './representacion.ts'

export const TAMANO_TORNEO = 2

export function torneo(poblacion: readonly Individuo[], azar: Azar): Individuo {
  let mejor = poblacion[azar.entero(poblacion.length)]
  for (let k = 1; k < TAMANO_TORNEO; k++) {
    const otro = poblacion[azar.entero(poblacion.length)]
    if (comparar(otro, mejor) < 0) mejor = otro
  }
  return mejor
}

/** Cruza por grupo. El hijo queda sin evaluar. */
export function cruzar(pr: Problema, a: Individuo, b: Individuo, azar: Azar): Individuo {
  const hijo = clonar(a)
  for (const genes of pr.genesPorGrupo) {
    if (azar.numero() < 0.5) continue
    for (const i of genes) {
      hijo.dia[i] = b.dia[i]
      hijo.hora[i] = b.hora[i]
      hijo.salon[i] = b.salon[i]
    }
  }
  hijo.duras = Infinity
  hijo.blandas = Infinity
  return hijo
}

// ---------------------------------------------------------------------------
// Movimientos con deshacer
// ---------------------------------------------------------------------------

/** Posición anterior de los genes que tocó un movimiento (hasta 3), para deshacerlo. */
export interface Cambio {
  n: number
  gen: Int32Array
  dia: Int8Array
  hora: Int8Array
  salon: Int16Array
}

export function crearCambio(): Cambio {
  return { n: 0, gen: new Int32Array(3), dia: new Int8Array(3), hora: new Int8Array(3), salon: new Int16Array(3) }
}

function guardar(cambio: Cambio, ind: Individuo, i: number) {
  const k = cambio.n++
  cambio.gen[k] = i
  cambio.dia[k] = ind.dia[i]
  cambio.hora[k] = ind.hora[i]
  cambio.salon[k] = ind.salon[i]
}

export function deshacer(pr: Problema, oc: Ocupacion | null, ind: Individuo, cambio: Cambio) {
  for (let k = cambio.n - 1; k >= 0; k--) {
    moverGen(pr, oc, ind, cambio.gen[k], cambio.dia[k], cambio.hora[k], cambio.salon[k])
  }
  cambio.n = 0
}

/** N1: mueve el gen i a (d, h, s). */
export function moverN1(pr: Problema, oc: Ocupacion | null, ind: Individuo, i: number, d: number, h: number, s: number, cambio: Cambio) {
  cambio.n = 0
  guardar(cambio, ind, i)
  moverGen(pr, oc, ind, i, d, h, s)
}

/** N2: intercambia día y hora de i y j. Devuelve false (sin cambiar nada) si alguno no cabe. */
export function moverN2(pr: Problema, oc: Ocupacion | null, ind: Individuo, i: number, j: number, cambio: Cambio): boolean {
  cambio.n = 0
  if (i === j) return false
  const { genes } = pr
  if (!horaValida(pr, ind.hora[j], genes[i].duracion) || !horaValida(pr, ind.hora[i], genes[j].duracion)) return false
  if (ind.dia[i] === ind.dia[j] && ind.hora[i] === ind.hora[j]) return false
  guardar(cambio, ind, i)
  guardar(cambio, ind, j)
  const di = ind.dia[i]
  const hi = ind.hora[i]
  moverGen(pr, oc, ind, i, ind.dia[j], ind.hora[j], ind.salon[i])
  moverGen(pr, oc, ind, j, di, hi, ind.salon[j])
  return true
}

/** N3: i toma el día y la hora de j, j los de k y k los de i. False si alguno no cabe. */
export function moverN3(pr: Problema, oc: Ocupacion | null, ind: Individuo, i: number, j: number, k: number, cambio: Cambio): boolean {
  cambio.n = 0
  if (i === j || j === k || i === k) return false
  const { genes } = pr
  if (
    !horaValida(pr, ind.hora[j], genes[i].duracion) ||
    !horaValida(pr, ind.hora[k], genes[j].duracion) ||
    !horaValida(pr, ind.hora[i], genes[k].duracion)
  ) {
    return false
  }
  guardar(cambio, ind, i)
  guardar(cambio, ind, j)
  guardar(cambio, ind, k)
  const di = ind.dia[i]
  const hi = ind.hora[i]
  moverGen(pr, oc, ind, i, ind.dia[j], ind.hora[j], ind.salon[i])
  moverGen(pr, oc, ind, j, ind.dia[k], ind.hora[k], ind.salon[j])
  moverGen(pr, oc, ind, k, di, hi, ind.salon[k])
  return true
}

/** Posición al azar del dominio del gen i: [día, hora, salón], o null si el bloque no cabe. */
export function posicionAlAzar(pr: Problema, i: number, azar: Azar): [number, number, number] | null {
  const gen = pr.genes[i]
  const horas = pr.horaFin - pr.horaInicio - gen.duracion + 1
  if (horas <= 0 || pr.dias.length === 0) return null
  return [pr.dias[azar.entero(pr.dias.length)], pr.horaInicio + azar.entero(horas), gen.salones[azar.entero(gen.salones.length)]]
}

const INTENTOS_MUTACION = 10

/**
 * Mutación: un movimiento al azar de un vecindario elegido al azar (N1, N2 o N3). El individuo
 * queda sin evaluar. Devuelve false si no encontró un movimiento válido.
 */
export function mutar(pr: Problema, ind: Individuo, azar: Azar, cambio: Cambio = crearCambio()): boolean {
  const { movibles } = pr
  if (movibles.length === 0) return false
  const vecindario = azar.entero(movibles.length >= 3 ? 3 : movibles.length >= 2 ? 2 : 1)
  for (let intento = 0; intento < INTENTOS_MUTACION; intento++) {
    const i = movibles[azar.entero(movibles.length)]
    let hecho = false
    if (vecindario === 0) {
      const pos = posicionAlAzar(pr, i, azar)
      if (pos) {
        moverN1(pr, null, ind, i, pos[0], pos[1], pos[2], cambio)
        hecho = true
      }
    } else if (vecindario === 1) {
      hecho = moverN2(pr, null, ind, i, movibles[azar.entero(movibles.length)], cambio)
    } else {
      hecho = moverN3(pr, null, ind, i, movibles[azar.entero(movibles.length)], movibles[azar.entero(movibles.length)], cambio)
    }
    if (hecho) {
      ind.duras = Infinity
      ind.blandas = Infinity
      return true
    }
  }
  return false
}
