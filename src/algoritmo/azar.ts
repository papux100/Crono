// Generador de números aleatorios con semilla (mulberry32). Todo el azar del algoritmo pasa por
// aquí, para que la misma semilla repita la misma corrida.

export interface Azar {
  /** Número en [0, 1). */
  numero(): number
  /** Entero en [0, n). */
  entero(n: number): number
  /** Elemento al azar de una lista no vacía. */
  elegir<T>(lista: readonly T[]): T
  /** Baraja la lista en su lugar (Fisher–Yates) y la devuelve. */
  barajar<T>(lista: T[]): T[]
}

export function crearAzar(semilla: number): Azar {
  let estado = semilla >>> 0
  const numero = () => {
    estado = (estado + 0x6d2b79f5) >>> 0
    let t = estado
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const entero = (n: number) => Math.floor(numero() * n)
  return {
    numero,
    entero,
    elegir: (lista) => lista[entero(lista.length)],
    barajar: (lista) => {
      for (let i = lista.length - 1; i > 0; i--) {
        const j = entero(i + 1)
        const t = lista[i]
        lista[i] = lista[j]
        lista[j] = t
      }
      return lista
    },
  }
}

/** Semilla nueva para una corrida con `semilla: null`. Es el único uso de Math.random. */
export function semillaAleatoria(): number {
  return Math.floor(Math.random() * 4294967296) >>> 0
}
