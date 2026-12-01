// Experimentos para el artículo: memético contra genético con el mismo presupuesto por corrida
// (evaluaciones de la aptitud, o tiempo), varias semillas, y el mejor horario contra el horario real.
//
// Uso:
//   npm run experimentos
//   npm run experimentos -- --evaluaciones 20000 --semillas 2     (prueba rápida)
//   npm run experimentos -- --tiempo 60
//
// El límite por defecto son 900 000 evaluaciones por corrida: no depende de qué tan cargado esté el
// equipo, a diferencia del tiempo. Se revisa al terminar cada generación (en el memético, unas 18 000
// evaluaciones), así que una corrida puede pasarse un poco; el CSV guarda las evaluaciones reales.
//
// Opciones:
//   --archivo ruta    proyecto (por defecto datos/sintetico.json)
//   --real ruta       horario real para comparar (por defecto datos/horario-real.json)
//   --evaluaciones N  límite de evaluaciones por corrida (por defecto 900 000)
//   --tiempo S        en lugar de evaluaciones, límite de segundos por corrida
//   --semillas N      semillas 1..N por tipo (por defecto 10)
//   --salida carpeta  (por defecto resultados/experimentos)
//   --analizar carpeta  no corre nada: lee carpeta/corridas.csv e imprime el resumen y la prueba de Welch
//
// Archivos que escribe en la carpeta de salida:
//   corridas.csv      una fila por corrida: duras, blandas, desglose por regla, evaluaciones y tiempo
//   convergencia.csv  la mejor aptitud contra las evaluaciones (una fila cada vez que mejora el mejor)
//   comparacion.csv   el mejor horario contra el real, sin reglas de profesor ni horasSinCubrir
//   mejor-horario.json  el proyecto con el mejor horario encontrado
//
// Al final imprime una prueba t de Welch (varianzas distintas) sobre las blandas finales, memético
// contra genético, con su valor p a dos colas.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { compararAptitud, evaluarProyecto, type ResultadoAptitud } from '../src/algoritmo/aptitud.ts'
import { validarFactibilidad } from '../src/algoritmo/factibilidad.ts'
import { ejecutar, type ResultadoCorrida } from '../src/algoritmo/memetico.ts'
import { EXCLUIR_HORARIO_PUBLICADO, NOMBRES_REGLAS, REGLAS, esDura, type Regla } from '../src/algoritmo/reglas.ts'
import type { Proyecto, TipoAlgoritmo } from '../src/modelo/index.ts'
import { welch } from './estadistica.ts'
import { tabla } from './reporte.ts'

const TIPOS: TipoAlgoritmo[] = ['memetico', 'genetico']
/** Reglas que no se comparan con el horario real: no tiene profesores ni todos sus subgrupos. */
const EXCLUIR_COMPARACION = EXCLUIR_HORARIO_PUBLICADO

function uso(mensaje: string): never {
  console.error(mensaje)
  console.error('Uso: npm run experimentos -- [--archivo ruta] [--real ruta] [--evaluaciones N | --tiempo S] [--semillas N] [--salida carpeta] [--analizar carpeta]')
  process.exit(1)
}

const args = process.argv.slice(2)
let archivo = 'datos/sintetico.json'
let real = 'datos/horario-real.json'
/** Límite por corrida: evaluaciones (por defecto) o segundos. */
type Limite = { tipo: 'evaluaciones'; n: number } | { tipo: 'tiempo'; segundos: number }
let limite = { tipo: 'evaluaciones', n: 900_000 } as Limite
let limiteElegido = false
const elegirLimite = (nuevo: Limite) => {
  if (limiteElegido) uso('Usa --evaluaciones o --tiempo, no los dos.')
  limiteElegido = true
  limite = nuevo
}
let semillas = 10
let salida = 'resultados/experimentos'
let analizar: string | null = null
for (let i = 0; i < args.length; i++) {
  const valor = args[i + 1]
  switch (args[i]) {
    case '--archivo':
      archivo = valor ?? uso('Falta la ruta.')
      break
    case '--real':
      real = valor ?? uso('Falta la ruta.')
      break
    case '--tiempo': {
      const segundos = Number(valor)
      if (!(segundos > 0)) uso('--tiempo debe ser un número positivo.')
      elegirLimite({ tipo: 'tiempo', segundos })
      break
    }
    case '--evaluaciones': {
      const n = Number(valor)
      if (!Number.isInteger(n) || n < 1) uso('--evaluaciones debe ser un entero positivo.')
      elegirLimite({ tipo: 'evaluaciones', n })
      break
    }
    case '--semillas':
      semillas = Number(valor)
      if (!Number.isInteger(semillas) || semillas < 1) uso('--semillas debe ser un entero positivo.')
      break
    case '--salida':
      salida = valor ?? uso('Falta la carpeta.')
      break
    case '--analizar':
      analizar = valor ?? uso('Falta la carpeta.')
      break
    default:
      uso(`Opción desconocida: ${args[i]}`)
  }
  i++
}

/** Prueba t de Welch sobre las blandas finales, memético contra genético. */
function imprimirWelch(blandasPorTipo: Map<string, number[]>, durasPorTipo: Map<string, number[]>) {
  const m = blandasPorTipo.get('memetico') ?? []
  const g = blandasPorTipo.get('genetico') ?? []
  if (m.length < 2 || g.length < 2) {
    console.log('\nPrueba t de Welch: hacen falta al menos 2 corridas de cada tipo.')
    return
  }
  const r = welch(m, g)
  const p = r.p < 1e-4 ? r.p.toExponential(2) : r.p.toFixed(4)
  console.log('\nPrueba t de Welch sobre las blandas finales (memético contra genético, dos colas):')
  console.log(
    `  medias ${r.mediaA.toFixed(1)} contra ${r.mediaB.toFixed(1)}; t = ${r.t.toFixed(3)}, gl = ${r.gl.toFixed(2)}, p = ${p}` +
      (r.p < 0.05 ? ' (diferencia significativa con α = 0.05)' : ' (sin diferencia significativa con α = 0.05)'),
  )
  const conDuras = (durasPorTipo.get('genetico') ?? []).filter((d) => d > 0).length
  if (conDuras > 0) {
    console.log(`  Ojo: ${conDuras} corridas del genético terminaron con duras; sus blandas son de horarios con choques.`)
  }
}

// Modo --analizar: resumen y prueba de Welch a partir de un corridas.csv ya guardado.
if (analizar) {
  const [encabezado, ...filas] = readFileSync(path.resolve(analizar, 'corridas.csv'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(','))
  const col = (nombre: string) => encabezado.indexOf(nombre)
  const blandasPorTipo = new Map<string, number[]>()
  const durasPorTipo = new Map<string, number[]>()
  for (const f of filas) {
    const tipo = f[col('tipo')]
    blandasPorTipo.set(tipo, [...(blandasPorTipo.get(tipo) ?? []), Number(f[col('blandas')])])
    durasPorTipo.set(tipo, [...(durasPorTipo.get(tipo) ?? []), Number(f[col('duras')])])
  }
  console.log(`Corridas en ${path.join(analizar, 'corridas.csv')}: ${filas.length}`)
  for (const [tipo, b] of blandasPorTipo) {
    const d = durasPorTipo.get(tipo)!
    console.log(`  ${tipo}: ${b.length} corridas, duras ${d.join(' ')}; blandas ${b.join(' ')}`)
  }
  imprimirWelch(blandasPorTipo, durasPorTipo)
  process.exit(0)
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
const textoLimite =
  limite.tipo === 'tiempo' ? `${limite.segundos} s por corrida` : `${limite.n.toLocaleString('es-MX')} evaluaciones por corrida`
console.log(
  `\n${TIPOS.length} tipos × ${semillas} semillas, ${textoLimite}` +
    (limite.tipo === 'tiempo' ? ` ≈ ${Math.ceil((TIPOS.length * semillas * limite.segundos) / 60)} min` : '') +
    '\n',
)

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
      ...(limite.tipo === 'tiempo' ? { limiteMs: limite.segundos * 1000 } : { limiteEvaluaciones: limite.n }),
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

console.log(`\nResumen (${semillas} semillas, ${textoLimite}; media ± desviación estándar)`)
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

imprimirWelch(
  new Map(TIPOS.map((t) => [t, corridas.filter((c) => c.tipo === t).map((c) => c.r.aptitud.blandas)])),
  new Map(TIPOS.map((t) => [t, corridas.filter((c) => c.tipo === t).map((c) => c.r.aptitud.duras)])),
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
