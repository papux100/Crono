// Evalúa el horario de un proyecto con la función de aptitud e imprime el desglose.
//
// Uso:
//   npm run evaluar -- datos/horario-real.json
//   npm run evaluar -- datos/horario-real.json --excluir choqueProfesor,prefiereNo
//   npm run evaluar -- datos/horario-real.json --todas
//
// --excluir <regla,...>  deja esas reglas fuera de los totales y las muestra aparte como excluidas.
// --todas                lista todas las violaciones (por defecto, hasta 10 por regla).

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { evaluar, evaluarProyecto } from '../src/algoritmo/aptitud.ts'
import { prepararIndice } from '../src/algoritmo/indice.ts'
import { NOMBRES_REGLAS, REGLAS, esDura, esRegla, type Regla } from '../src/algoritmo/reglas.ts'
import type { Proyecto } from '../src/modelo/index.ts'
import { imprimirDesglose } from './reporte.ts'

const LIMITE_POR_REGLA = 10
const CALENTAMIENTO = 3000
const REPETICIONES = 5000

function uso(mensaje: string): never {
  console.error(mensaje)
  console.error('Uso: npm run evaluar -- <proyecto.json> [--excluir regla1,regla2] [--todas]')
  console.error(`Reglas: ${REGLAS.join(', ')}`)
  process.exit(1)
}

const args = process.argv.slice(2)
let archivo: string | null = null
let todas = false
const excluir: Regla[] = []
for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  if (arg === '--todas') todas = true
  else if (arg === '--excluir') {
    const lista = args[++i]
    if (!lista) uso('Falta la lista de reglas después de --excluir.')
    for (const regla of lista.split(',').map((r) => r.trim()).filter(Boolean)) {
      if (!esRegla(regla)) uso(`Regla desconocida: ${regla}`)
      excluir.push(regla)
    }
  } else if (arg.startsWith('--')) uso(`Opción desconocida: ${arg}`)
  else if (archivo) uso('Solo se evalúa un archivo a la vez.')
  else archivo = arg
}
if (!archivo) uso('Falta el archivo del proyecto.')

const proyecto = JSON.parse(readFileSync(path.resolve(archivo), 'utf8')) as Proyecto
const inicio = performance.now()
const resultado = evaluarProyecto(proyecto, { detalle: true, excluir })
const ms = performance.now() - inicio
const excluidas = new Set(resultado.excluidas)

// Velocidad de la ruta rápida (sin detalle), la que usa el algoritmo.
const indice = prepararIndice(proyecto)
for (let i = 0; i < CALENTAMIENTO; i++) evaluar(indice, proyecto.horario)
const inicioRapida = performance.now()
for (let i = 0; i < REPETICIONES; i++) evaluar(indice, proyecto.horario)
const microsegundos = ((performance.now() - inicioRapida) * 1000) / REPETICIONES

console.log(`Archivo: ${archivo}`)
console.log(`Clases: ${proyecto.horario.length}`)
console.log(`Tiempo: ${ms.toFixed(1)} ms con detalle (primera llamada); ${microsegundos.toFixed(1)} µs sin detalle (promedio de ${REPETICIONES})`)
console.log()
imprimirDesglose(resultado, proyecto.configuracion.pesos)
console.log()

console.log(todas ? 'Violaciones' : `Violaciones (hasta ${LIMITE_POR_REGLA} por regla; --todas para verlas completas)`)
for (const regla of REGLAS) {
  const lista = resultado.violaciones.filter((v) => v.regla === regla)
  if (lista.length === 0) continue
  const marca = excluidas.has(regla) ? ' [excluida]' : ''
  const unidad = esDura(regla) ? `${resultado.desglose[regla].cantidad} h` : `penalización ${resultado.desglose[regla].penalizacion}`
  console.log()
  console.log(`${NOMBRES_REGLAS[regla]} (${regla})${marca}: ${lista.length} casos, ${unidad}`)
  for (const v of todas ? lista : lista.slice(0, LIMITE_POR_REGLA)) {
    const costo = v.tipo === 'dura' ? `${v.cantidad} h` : `+${v.penalizacion}`
    console.log(`  [${costo}] ${v.mensaje}`)
  }
  if (!todas && lista.length > LIMITE_POR_REGLA) console.log(`  … y ${lista.length - LIMITE_POR_REGLA} más`)
}
