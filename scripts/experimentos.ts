// Experimentos para el artículo: memético contra genético con el mismo límite de tiempo, varias
// semillas, y el mejor horario contra el horario real.
//
// Uso:
//   npm run experimentos
//   npm run experimentos -- --tiempo 5 --semillas 2        (prueba rápida)
//
// Opciones:
//   --archivo ruta    proyecto (por defecto datos/sintetico.json)
//   --real ruta       horario real para comparar (por defecto datos/horario-real.json)
//   --tiempo S        segundos por corrida (por defecto 60)
//   --semillas N      semillas 1..N por tipo (por defecto 10)
//   --salida carpeta  (por defecto resultados/experimentos)
//
// Archivos que escribe en la carpeta de salida:
//   corridas.csv      una fila por corrida: duras, blandas, desglose por regla, evaluaciones y tiempo
//   convergencia.csv  la mejor aptitud contra las evaluaciones (una fila cada vez que mejora el mejor)
//   comparacion.csv   el mejor horario contra el real, sin reglas de profesor ni horasSinCubrir
//   mejor-horario.json  el proyecto con el mejor horario encontrado

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { compararAptitud, evaluarProyecto, type ResultadoAptitud } from '../src/algoritmo/aptitud.ts'
import { validarFactibilidad } from '../src/algoritmo/factibilidad.ts'
import { ejecutar, type ResultadoCorrida } from '../src/algoritmo/memetico.ts'
import { NOMBRES_REGLAS, REGLAS, esDura, type Regla } from '../src/algoritmo/reglas.ts'
import type { Proyecto, TipoAlgoritmo } from '../src/modelo/index.ts'
import { tabla } from './reporte.ts'

const TIPOS: TipoAlgoritmo[] = ['memetico', 'genetico']
/** Reglas que no se comparan con el horario real: no tiene profesores ni todos sus subgrupos. */
const EXCLUIR_COMPARACION: Regla[] = ['choqueProfesor', 'disponibilidadProfesor', 'maxHorasDia', 'prefiereNo', 'horasSinCubrir']

function uso(mensaje: string): never {
  console.error(mensaje)
  console.error('Uso: npm run experimentos -- [--archivo ruta] [--real ruta] [--tiempo S] [--semillas N] [--salida carpeta]')
  process.exit(1)
}

const args = process.argv.slice(2)
let archivo = 'datos/sintetico.json'
let real = 'datos/horario-real.json'
let segundos = 60
let semillas = 10
let salida = 'resultados/experimentos'
for (let i = 0; i < args.length; i++) {
  const valor = args[i + 1]
  switch (args[i]) {
    case '--archivo':
      archivo = valor ?? uso('Falta la ruta.')
      break
    case '--real':
      real = valor ?? uso('Falta la ruta.')
      break
    case '--tiempo':
      segundos = Number(valor)
      if (!(segundos > 0)) uso('--tiempo debe ser un número positivo.')
      break
    case '--semillas':
      semillas = Number(valor)
      if (!Number.isInteger(semillas) || semillas < 1) uso('--semillas debe ser un entero positivo.')
      break
    case '--salida':
      salida = valor ?? uso('Falta la carpeta.')
      break
    default:
      uso(`Opción desconocida: ${args[i]}`)
  }
  i++
}

const cargar = (ruta: string) => JSON.parse(readFileSync(path.resolve(ruta), 'utf8')) as Proyecto
const proyecto = cargar(archivo)
mkdirSync(path.resolve(salida), { recursive: true })

// CSV con comas; se citan los textos que lo necesitan.
function csv(filas: (string | number)[][]): string {
  const celda = (v: string | number) => {
    const t = typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : v
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return filas.map((f) => f.map(celda).join(',')).join('\n') + '\n'
}

// ---------------------------------------------------------------------------
// Validación previa
// ---------------------------------------------------------------------------

console.log(`Proyecto: ${archivo}`)
const hallazgos = validarFactibilidad(proyecto)
const errores = hallazgos.filter((h) => h.nivel === 'error')
if (hallazgos.length === 0) console.log('Validación previa: sin errores ni avisos.')
for (const h of hallazgos) console.log(`  [${h.nivel}] ${h.mensaje}`)
if (errores.length) console.log(`Ojo: ${errores.length} errores de factibilidad; ningún algoritmo llegará a 0 duras.`)
console.log(`\n${TIPOS.length} tipos × ${semillas} semillas × ${segundos} s ≈ ${Math.ceil((TIPOS.length * semillas * segundos) / 60)} min\n`)

// ---------------------------------------------------------------------------
// Corridas
// ---------------------------------------------------------------------------

interface Corrida {
  tipo: TipoAlgoritmo
  semilla: number
  r: ResultadoCorrida
  /** Primera generación con 0 duras. */
  cero: { evaluaciones: number; ms: number; generacion: number } | null
}

const corridas: Corrida[] = []
for (const tipo of TIPOS) {
  for (let semilla = 1; semilla <= semillas; semilla++) {
    const r = ejecutar(proyecto, {
      // Solo para por tiempo: generaciones y paro sin mejora quedan sin límite práctico.
      parametros: { tipo, semilla, generaciones: Number.MAX_SAFE_INTEGER, paroSinMejora: Number.MAX_SAFE_INTEGER },
      limiteMs: segundos * 1000,
    })
    const p0 = r.historial.find((p) => p.mejor.duras === 0)
    const cero = p0 ? { evaluaciones: p0.evaluaciones, ms: p0.ms, generacion: p0.generacion } : null
    corridas.push({ tipo, semilla, r, cero })
    console.log(
      `${tipo.padEnd(8)} semilla ${String(semilla).padStart(2)}: ${String(r.aptitud.duras).padStart(3)} duras, ` +
        `${String(r.aptitud.blandas).padStart(5)} blandas, ${String(r.generaciones).padStart(6)} generaciones, ` +
        `${String(r.evaluaciones).padStart(8)} evaluaciones, ${(r.ms / 1000).toFixed(1)} s` +
        (cero ? `; 0 duras en la generación ${cero.generacion} (${cero.evaluaciones} evaluaciones, ${(cero.ms / 1000).toFixed(1)} s)` : ''),
    )
  }
}

// corridas.csv
const blandas = REGLAS.filter((r) => !esDura(r))
writeFileSync(
  path.resolve(salida, 'corridas.csv'),
  csv([
    [
      'tipo',
      'semilla',
      'duras',
      'blandas',
      'generaciones',
      'evaluaciones',
      'ms',
      'motivo',
      'generacion_0_duras',
      'evaluaciones_0_duras',
      'ms_0_duras',
      ...REGLAS,
      ...blandas.map((r) => `${r}_penalizacion`),
    ],
    ...corridas.map(({ tipo, semilla, r, cero }) => [
      tipo,
      semilla,
      r.aptitud.duras,
      r.aptitud.blandas,
      r.generaciones,
      r.evaluaciones,
      Math.round(r.ms),
      r.motivo,
      cero?.generacion ?? '',
      cero?.evaluaciones ?? '',
      cero ? Math.round(cero.ms) : '',
      ...REGLAS.map((regla) => r.aptitud.desglose[regla].cantidad),
      ...blandas.map((regla) => r.aptitud.desglose[regla].penalizacion),
    ]),
  ]),
)

// convergencia.csv: la primera generación, cada vez que mejora el mejor y la última.
const filasConvergencia: (string | number)[][] = [
  ['tipo', 'semilla', 'generacion', 'evaluaciones', 'ms', 'mejor_duras', 'mejor_blandas', 'promedio_duras', 'promedio_blandas'],
]
for (const { tipo, semilla, r } of corridas) {
  r.historial.forEach((p, k) => {
    const previo = r.historial[k - 1]
    const cambia = !previo || previo.mejor.duras !== p.mejor.duras || previo.mejor.blandas !== p.mejor.blandas
    if (cambia || k === r.historial.length - 1) {
      filasConvergencia.push([tipo, semilla, p.generacion, p.evaluaciones, Math.round(p.ms), p.mejor.duras, p.mejor.blandas, p.promedio.duras, p.promedio.blandas])
    }
  })
}
writeFileSync(path.resolve(salida, 'convergencia.csv'), csv(filasConvergencia))

// ---------------------------------------------------------------------------
// Resumen por tipo
// ---------------------------------------------------------------------------

const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
const desv = (xs: number[]) => {
  const m = media(xs)
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, xs.length - 1))
}
const fmt = (xs: number[], d = 1) => `${media(xs).toFixed(d)} ± ${desv(xs).toFixed(d)}`

console.log(`\nResumen (${semillas} semillas, ${segundos} s por corrida; media ± desviación estándar)`)
tabla(
  ['tipo', 'duras', 'blandas', 'mejor blandas', 'corridas con 0 duras', 'evaluaciones', 'generaciones', 'evaluaciones hasta 0 duras', 's hasta 0 duras'],
  TIPOS.map((tipo) => {
    const de = corridas.filter((c) => c.tipo === tipo)
    const ceros = de.filter((c) => c.cero)
    const conCero = de.filter((c) => c.r.aptitud.duras === 0)
    return [
      tipo,
      fmt(de.map((c) => c.r.aptitud.duras)),
      fmt(de.map((c) => c.r.aptitud.blandas)),
      conCero.length ? Math.min(...conCero.map((c) => c.r.aptitud.blandas)) : '-',
      `${conCero.length} de ${de.length}`,
      fmt(de.map((c) => c.r.evaluaciones), 0),
      fmt(de.map((c) => c.r.generaciones), 0),
      ceros.length ? fmt(ceros.map((c) => c.cero!.evaluaciones), 0) : '-',
      ceros.length ? fmt(ceros.map((c) => c.cero!.ms / 1000)) : '-',
    ]
  }),
)

// ---------------------------------------------------------------------------
// Mejor horario contra el horario real
// ---------------------------------------------------------------------------

const mejor = corridas.reduce((a, b) => (compararAptitud(b.r.aptitud, a.r.aptitud) < 0 ? b : a))
const generado: Proyecto = { ...proyecto, horario: mejor.r.horario }
writeFileSync(path.resolve(salida, 'mejor-horario.json'), JSON.stringify(generado, null, 2) + '\n')

const proyectoReal = cargar(real)
const aptReal = evaluarProyecto(proyectoReal, { excluir: EXCLUIR_COMPARACION })
const aptGenerado = evaluarProyecto(generado, { excluir: EXCLUIR_COMPARACION })
const comparables = REGLAS.filter((r) => !EXCLUIR_COMPARACION.includes(r))
const fila = (regla: Regla, a: ResultadoAptitud) => [a.desglose[regla].cantidad, a.desglose[regla].penalizacion]

writeFileSync(
  path.resolve(salida, 'comparacion.csv'),
  csv([
    ['regla', 'nombre', 'tipo', 'real_cantidad', 'real_penalizacion', 'generado_cantidad', 'generado_penalizacion'],
    ...comparables.map((regla) => [regla, NOMBRES_REGLAS[regla], esDura(regla) ? 'dura' : 'blanda', ...fila(regla, aptReal), ...fila(regla, aptGenerado)]),
    ['total_duras', 'Total de duras (h)', 'dura', aptReal.duras, aptReal.duras, aptGenerado.duras, aptGenerado.duras],
    ['total_blandas', 'Total de blandas', 'blanda', '', aptReal.blandas, '', aptGenerado.blandas],
  ]),
)

console.log(
  `\nMejor horario (${mejor.tipo}, semilla ${mejor.semilla}) contra ${real}, sin ${EXCLUIR_COMPARACION.join(', ')}:`,
)
tabla(
  ['regla', 'tipo', 'real', 'generado'],
  [
    ...comparables
      .filter((r) => aptReal.desglose[r].cantidad || aptGenerado.desglose[r].cantidad)
      .map((r) => {
        const v = (a: ResultadoAptitud) => (esDura(r) ? `${a.desglose[r].cantidad} h` : `${a.desglose[r].cantidad} (${a.desglose[r].penalizacion})`)
        return [NOMBRES_REGLAS[r], esDura(r) ? 'dura' : 'blanda', v(aptReal), v(aptGenerado)]
      }),
    ['Total duras', 'dura', `${aptReal.duras} h`, `${aptGenerado.duras} h`],
    ['Total blandas', 'blanda', aptReal.blandas, aptGenerado.blandas],
  ],
)
console.log(`\nArchivos en ${salida}: corridas.csv, convergencia.csv, comparacion.csv, mejor-horario.json`)
