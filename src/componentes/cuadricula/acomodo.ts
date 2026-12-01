// Acomodo de los bloques de la cuadrícula dentro de la columna de cada día (función pura).
//
// - Un bloque del grupo completo ocupa toda la columna.
// - Los subgrupos van a media columna, como en EduPage: A a la izquierda y B a la derecha.
// - Si dos bloques se enciman en tiempo y en su mitad de columna (un choque, o un profesor con A y B
//   a la vez en su vista), todo ese tramo se reparte en carriles iguales para que se vean todos.

export type Carril = 'completo' | 'A' | 'B'

export interface BloqueEntrada {
  id: string
  /** Índice de la columna (día). */
  dia: number
  inicio: number
  fin: number
  carril: Carril
}

export interface BloqueAcomodado extends BloqueEntrada {
  /** Posición y ancho dentro de la columna, de 0 a 1. */
  izquierda: number
  ancho: number
  /** Se repartió en carriles porque se encima con otro bloque. */
  encimado: boolean
}

/** Mitades de columna que ocupa cada carril: [desde, hasta) en unidades de media columna. */
const PISTA: Record<Carril, [number, number]> = { completo: [0, 2], A: [0, 1], B: [1, 2] }

const seEnciman = (a: BloqueEntrada, b: BloqueEntrada) => a.inicio < b.fin && b.inicio < a.fin

function chocan(a: BloqueEntrada, b: BloqueEntrada): boolean {
  const [a0, a1] = PISTA[a.carril]
  const [b0, b1] = PISTA[b.carril]
  return seEnciman(a, b) && a0 < b1 && b0 < a1
}

export function acomodarBloques(bloques: readonly BloqueEntrada[]): BloqueAcomodado[] {
  const resultado: BloqueAcomodado[] = []
  const porDia = new Map<number, BloqueEntrada[]>()
  for (const b of bloques) porDia.set(b.dia, [...(porDia.get(b.dia) ?? []), b])

  for (const delDia of porDia.values()) {
    const orden = [...delDia].sort((a, b) => a.inicio - b.inicio || b.fin - a.fin || a.id.localeCompare(b.id))
    // Tramos: bloques unidos por encimarse en tiempo.
    let tramo: BloqueEntrada[] = []
    let finTramo = -Infinity
    const cerrar = () => {
      if (tramo.length) resultado.push(...acomodarTramo(tramo))
      tramo = []
    }
    for (const b of orden) {
      if (b.inicio >= finTramo) {
        cerrar()
        finTramo = b.fin
      } else finTramo = Math.max(finTramo, b.fin)
      tramo.push(b)
    }
    cerrar()
  }
  return resultado
}

function acomodarTramo(tramo: BloqueEntrada[]): BloqueAcomodado[] {
  const hayChoque = tramo.some((a, i) => tramo.slice(i + 1).some((b) => chocan(a, b)))
  if (!hayChoque) {
    return tramo.map((b) => {
      const [desde, hasta] = PISTA[b.carril]
      return { ...b, izquierda: desde / 2, ancho: (hasta - desde) / 2, encimado: false }
    })
  }
  // Carriles: cada bloque va al primero que ya esté libre a su hora de inicio.
  const finCarril: number[] = []
  const carrilDe = tramo.map((b) => {
    let k = finCarril.findIndex((fin) => fin <= b.inicio)
    if (k < 0) k = finCarril.push(0) - 1
    finCarril[k] = b.fin
    return k
  })
  const n = finCarril.length
  return tramo.map((b, i) => ({ ...b, izquierda: carrilDe[i] / n, ancho: 1 / n, encimado: true }))
}
