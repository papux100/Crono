// Corre el algoritmo sobre un proyecto, muestra el progreso y el desglose final, y guarda el
// proyecto con el horario resultante.
//
// Uso:
//   npm run correr -- datos/sintetico.json --semilla 1
//   npm run correr -- datos/sintetico.json --semilla 1 --tipo genetico --generaciones 100
//
// Opciones (cambian `configuracion.algoritmo` solo para esta corrida):
//   --semilla N        semilla del generador (por defecto la del proyecto; si es null, una al azar)
//   --tipo T           memetico | genetico
//   --generaciones N   --poblacion N   --paro N (generaciones sin mejora)   --pasos N (pasos de LS1)
//   --cada N           imprime el progreso cada N generaciones (por defecto 10)
//   --salida ruta      archivo de salida (por defecto resultados/<nombre>-<tipo>-s<semilla>.json)

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { validarFactibilidad } from '../src/algoritmo/factibilidad.ts'
import { revisarAsignaciones } from '../src/lib/asignaciones.ts'
import { ejecutar, type Progreso } from '../src/algoritmo/memetico.ts'
import type { ParametrosAlgoritmo, Proyecto } from '../src/modelo/index.ts'
import { imprimirDesglose } from './reporte.ts'

function uso(mensaje: string): never {
  console.error(mensaje)
  console.error(
    'Uso: npm run correr -- <proyecto.json> [--semilla N] [--tipo memetico|genetico] [--generaciones N] [--poblacion N] [--paro N] [--pasos N] [--cada N] [--salida ruta]',
  )
  process.exit(1)
}

const args = process.argv.slice(2)
let archivo: string | null = null
let salida: string | null = null
let cada = 10
const cambios: Partial<ParametrosAlgoritmo> = {}

function numero(valor: string | undefined, opcion: string): number {
  const n = Number(valor)
  if (valor === undefined || !Number.isFinite(n)) uso(`Falta un número después de ${opcion}.`)
  return n
}

for (let i = 0; i < args.length; i++) {
  const arg = args[i]
  switch (arg) {
    case '--semilla':
      cambios.semilla = numero(args[++i], arg)
      break
    case '--tipo': {
      const tipo = args[++i]
      if (tipo !== 'memetico' && tipo !== 'genetico') uso('--tipo debe ser memetico o genetico.')
      cambios.tipo = tipo
      break
    }
    case '--generaciones':
      cambios.generaciones = numero(args[++i], arg)
      break
    case '--poblacion':
      cambios.poblacion = numero(args[++i], arg)
      break
    case '--paro':
      cambios.paroSinMejora = numero(args[++i], arg)
      break
    case '--pasos':
      cambios.pasosBusquedaLocal = numero(args[++i], arg)
      break
    case '--cada':
      cada = Math.max(1, numero(args[++i], arg))
      break
    case '--salida':
      salida = args[++i] ?? uso('Falta la ruta después de --salida.')
      break
    default:
      if (arg.startsWith('--')) uso(`Opción desconocida: ${arg}`)
      if (archivo) uso('Solo se corre un archivo a la vez.')
      archivo = arg
  }
}
if (!archivo) uso('Falta el archivo del proyecto.')

const proyecto = JSON.parse(readFileSync(path.resolve(archivo), 'utf8')) as Proyecto

// Validación previa: en la interfaz los errores bloquean; aquí solo se muestran.
// Incluye la revisión de las materias que puede impartir cada profesor (`Profesor.materias`).
const hallazgos = [...revisarAsignaciones(proyecto), ...validarFactibilidad(proyecto)]
console.log(hallazgos.length ? 'Validación previa:' : 'Validación previa: sin errores ni avisos.')
for (const h of hallazgos) console.log(`  [${h.nivel}] ${h.mensaje}`)
console.log()

const fmt = (n: number, d = 1) => n.toFixed(d)
const linea = (p: Progreso) =>
  `gen ${String(p.generacion).padStart(4)}  mejor ${String(p.mejor.duras).padStart(3)} duras / ${String(p.mejor.blandas).padStart(5)} blandas` +
  `  promedio ${fmt(p.promedio.duras).padStart(6)} / ${fmt(p.promedio.blandas).padStart(7)}` +
  `  ${String(p.evaluaciones).padStart(8)} evaluaciones  ${fmt(p.ms / 1000)} s`

let ultima: Progreso | null = null
const resultado = ejecutar(proyecto, {
  parametros: cambios,
  alProgreso: (p) => {
    ultima = p
    if (p.generacion % cada === 0) console.log(linea(p))
  },
})
if (ultima && (ultima as Progreso).generacion % cada !== 0) console.log(linea(ultima))

const { parametros } = resultado
console.log()
console.log(`Archivo: ${archivo}`)
console.log(
  `Tipo: ${parametros.tipo}  semilla: ${resultado.semilla}  población: ${parametros.poblacion}  generaciones: ${resultado.generaciones} de ${parametros.generaciones}` +
    `  paro: ${resultado.motivo}`,
)
console.log(
  `Tiempo: ${fmt(resultado.ms / 1000)} s  evaluaciones: ${resultado.evaluaciones}  (${fmt((resultado.ms * 1000) / Math.max(1, resultado.evaluaciones))} µs por evaluación, con todo el algoritmo)`,
)
console.log()
imprimirDesglose(resultado.aptitud, proyecto.configuracion.pesos)

const destino =
  salida ?? path.join('resultados', `${path.basename(archivo, '.json')}-${parametros.tipo}-s${resultado.semilla}.json`)
mkdirSync(path.dirname(path.resolve(destino)), { recursive: true })
writeFileSync(path.resolve(destino), JSON.stringify({ ...proyecto, horario: resultado.horario }, null, 2) + '\n')
console.log()
console.log(`Horario guardado en ${destino}`)
