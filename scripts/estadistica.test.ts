// Pruebas de la prueba t de Welch contra valores de tablas y formas cerradas. Uso: npm test

import { expect, test } from 'vitest'
import { betaIncompleta, logGamma, valorPT, welch } from './estadistica.ts'

test('log Γ en enteros y en 1/2', () => {
  expect(logGamma(5)).toBeCloseTo(Math.log(24), 10)
  expect(logGamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 10)
})

test('beta incompleta: casos con forma cerrada', () => {
  // I_x(1, 1) = x; I_x(a, 1) = x^a
  expect(betaIncompleta(1, 1, 0.3)).toBeCloseTo(0.3, 12)
  expect(betaIncompleta(3, 1, 0.5)).toBeCloseTo(0.125, 12)
})

test('valor p de t contra tablas', () => {
  // Valores críticos a dos colas de la distribución t.
  expect(valorPT(2.228, 10)).toBeCloseTo(0.05, 3)
  expect(valorPT(1.812, 10)).toBeCloseTo(0.1, 3)
  expect(valorPT(3.169, 10)).toBeCloseTo(0.01, 3)
  expect(valorPT(2.086, 20)).toBeCloseTo(0.05, 3)
  expect(valorPT(1.96, 1e7)).toBeCloseTo(0.05, 3)
  // Con 1 grado de libertad (Cauchy): p = 1 − 2·atan(t)/π.
  for (const t of [0.5, 1, 3, 12.706]) expect(valorPT(t, 1)).toBeCloseTo(1 - (2 * Math.atan(t)) / Math.PI, 10)
  expect(valorPT(0, 7)).toBeCloseTo(1, 12)
})

test('Welch: ejemplo clásico (1:5 contra 2, 4, …, 10)', () => {
  const r = welch([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])
  expect(r.t).toBeCloseTo(-1.8974, 4)
  expect(r.gl).toBeCloseTo(5.8824, 4)
  expect(r.p).toBeCloseTo(0.1077, 3)
  // Es simétrica.
  expect(welch([2, 4, 6, 8, 10], [1, 2, 3, 4, 5]).p).toBeCloseTo(r.p, 12)
})

test('Welch: muestras sin varianza', () => {
  expect(welch([3, 3], [3, 3]).p).toBe(1)
  expect(welch([3, 3], [4, 4]).p).toBe(0)
})
