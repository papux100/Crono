// Tablas de texto compartidas por los scripts que imprimen resultados de la aptitud.

import type { ResultadoAptitud } from '../src/algoritmo/aptitud.ts'
import { NOMBRES_REGLAS, REGLAS_BLANDAS, REGLAS_DURAS, esDura, type Regla } from '../src/algoritmo/reglas.ts'
import type { Pesos } from '../src/modelo/index.ts'

export function tabla(encabezado: string[], filas: (string | number)[][]) {
  const anchos = encabezado.map((e, c) => Math.max(e.length, ...filas.map((f) => String(f[c]).length)))
  const linea = (f: (string | number)[]) =>
    f.map((v, c) => (typeof v === 'number' ? String(v).padStart(anchos[c]) : String(v).padEnd(anchos[c]))).join('  ')
  console.log(linea(encabezado))
  console.log(anchos.map((a) => '-'.repeat(a)).join('  '))
  for (const f of filas) console.log(linea(f))
}

/** Tablas de reglas duras y blandas, excluidas aparte, y los totales. */
export function imprimirDesglose(resultado: ResultadoAptitud, pesos: Partial<Pesos>) {
  const excluidas = new Set(resultado.excluidas)
  const filaDura = (r: Regla) => [r, NOMBRES_REGLAS[r], resultado.desglose[r].cantidad]
  const filaBlanda = (r: Regla) => [
    r,
    NOMBRES_REGLAS[r],
    resultado.desglose[r].cantidad,
    (pesos as Record<string, number>)[r] ?? 0,
    resultado.desglose[r].penalizacion,
  ]
  console.log('Reglas duras (horas en violación)')
  tabla(['regla', 'nombre', 'horas'], REGLAS_DURAS.filter((r) => !excluidas.has(r)).map(filaDura))
  console.log()
  console.log('Reglas blandas')
  tabla(['regla', 'nombre', 'cantidad', 'peso', 'penalización'], REGLAS_BLANDAS.filter((r) => !excluidas.has(r)).map(filaBlanda))
  console.log()
  if (excluidas.size) {
    console.log('Excluidas (no suman a los totales)')
    tabla(
      ['regla', 'nombre', 'tipo', 'cantidad', 'penalización'],
      resultado.excluidas.map((r) => [r, NOMBRES_REGLAS[r], esDura(r) ? 'dura' : 'blanda', resultado.desglose[r].cantidad, resultado.desglose[r].penalizacion]),
    )
    console.log()
  }
  console.log(`Total duras: ${resultado.duras} h`)
  console.log(`Total blandas: ${resultado.blandas}`)
}
