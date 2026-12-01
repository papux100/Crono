// Estadística para los experimentos: prueba t de Welch (varianzas distintas) con su valor p a dos colas.
// Sin dependencias: el valor p sale de la función beta incompleta regularizada (Numerical Recipes,
// fracción continua de Lentz) y log Γ por la aproximación de Lanczos.

export interface ResultadoWelch {
  /** Estadístico t: (media de a − media de b) / error estándar. */
  t: number
  /** Grados de libertad de Welch–Satterthwaite. */
  gl: number
  /** Valor p a dos colas. */
  p: number
  mediaA: number
  mediaB: number
}

export function media(xs: readonly number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length
}

/** Varianza muestral (n − 1). */
export function varianza(xs: readonly number[]): number {
  const m = media(xs)
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)
}

const LANCZOS = [
  676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
]

/** log Γ(x) para x > 0. */
export function logGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x)
  x -= 1
  let a = 0.99999999999980993
  const t = x + 7.5
  for (let i = 0; i < LANCZOS.length; i++) a += LANCZOS[i] / (x + i + 1)
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a)
}

/** Fracción continua de la beta incompleta. */
function betaFraccion(a: number, b: number, x: number): number {
  const MAX = 300
  const EPS = 3e-16
  const MIN = 1e-300
  let c = 1
  let d = 1 - ((a + b) * x) / (a + 1)
  if (Math.abs(d) < MIN) d = MIN
  d = 1 / d
  let h = d
  for (let m = 1; m <= MAX; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < MIN) d = MIN
    c = 1 + aa / c
    if (Math.abs(c) < MIN) c = MIN
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1))
    d = 1 + aa * d
    if (Math.abs(d) < MIN) d = MIN
    c = 1 + aa / c
    if (Math.abs(c) < MIN) c = MIN
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < EPS) break
  }
  return h
}

/** Beta incompleta regularizada I_x(a, b). */
export function betaIncompleta(a: number, b: number, x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const ln = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  const factor = Math.exp(ln)
  return x < (a + 1) / (a + b + 2) ? (factor * betaFraccion(a, b, x)) / a : 1 - (factor * betaFraccion(b, a, 1 - x)) / b
}

/** Valor p a dos colas de un estadístico t con gl grados de libertad. */
export function valorPT(t: number, gl: number): number {
  if (!Number.isFinite(t)) return 0
  return betaIncompleta(gl / 2, 0.5, gl / (gl + t * t))
}

/** Prueba t de Welch de dos muestras independientes (al menos 2 datos cada una). */
export function welch(a: readonly number[], b: readonly number[]): ResultadoWelch {
  if (a.length < 2 || b.length < 2) throw new Error('La prueba de Welch necesita al menos 2 datos por muestra.')
  const mediaA = media(a)
  const mediaB = media(b)
  const va = varianza(a) / a.length
  const vb = varianza(b) / b.length
  const se = Math.sqrt(va + vb)
  if (se === 0) {
    const t = mediaA === mediaB ? 0 : Math.sign(mediaA - mediaB) * Infinity
    return { t, gl: a.length + b.length - 2, p: mediaA === mediaB ? 1 : 0, mediaA, mediaB }
  }
  const t = (mediaA - mediaB) / se
  const gl = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1))
  return { t, gl, p: valorPT(t, gl), mediaA, mediaB }
}
