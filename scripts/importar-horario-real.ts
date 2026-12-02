// Importa el horario real transcrito (datos/horarios-reales.csv) y regenera dos archivos:
//
// - datos/isyte-2026-2.json: la instancia base, con las materias reales en lugar de las del mapa
//   curricular, una asignación sin profesor por cada componente, los salones y restricciones de los
//   catálogos de abajo y, en `horario`, solo las clases fijas en salón virtual.
// - datos/horario-real.json: la misma instancia con todas las clases publicadas en `horario` y con las
//   asignaciones tal como se publicaron (subgrupos solo donde aparecen los dos, "Grupo 1" y "Grupo 2").
//
// Subgrupos (interpretación confirmada con un alumno de la carrera, diciembre de 2026):
// - En el horario publicado, un componente con un solo subgrupo ("Grupo 1" o solo "Grupo 2") es en
//   realidad el grupo completo: la administración consiguió un salón o agregó sillas. Se importa sin
//   marca de subgrupo.
// - Solo es división real si aparecen los dos subgrupos.
// - CLASES_COMBINADAS corrige los casos en que el horario dice "Grupo 1" y "Grupo 2" a la misma hora
//   pero fue una sola clase del grupo completo (error de redacción del horario publicado). El CSV se
//   deja igual que la imagen.
// - La instancia divide solo por capacidad (`subgruposNecesarios`), no por lo que marque el horario.
//
// Uso: npm run importar:real
//
// De la instancia actual solo lee la configuración y los grupos (alumnos y turno), así que se puede volver
// a correr sin perder nada. Si una materia tiene horas distintas en dos grupos, o un componente tiene horas
// distintas en sus dos subgrupos, se detiene y lo reporta.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  DIAS,
  ALGORITMO_POR_DEFECTO,
  PESOS_POR_DEFECTO,
  alumnosPorBloque,
  salonCumple,
  subgruposNecesarios,
  type Asignacion,
  type Clase,
  type Componente,
  type Dia,
  type Grupo,
  type Materia,
  type Proyecto,
  type Restriccion,
  type Salon,
  type Subgrupos,
} from '../src/modelo/index.ts'

const raiz = path.resolve(import.meta.dirname, '..')
const rutaCsv = path.join(raiz, 'datos', 'horarios-reales.csv')
const rutaInstancia = path.join(raiz, 'datos', 'isyte-2026-2.json')
const rutaReal = path.join(raiz, 'datos', 'horario-real.json')

const base = JSON.parse(readFileSync(rutaInstancia, 'utf8')) as Proyecto

// ---------------------------------------------------------------------------
// Catálogos de la instancia
// ---------------------------------------------------------------------------

/**
 * Salones de la lista oficial de la facultad. Solo se incluyen los que aparecen en el horario real de
 * ISyTE (por eso no están E45-Telemática ni Sala D). E45-201 queda por confirmar: la lista dice
 * "Aula 201 Posgrado, 21 sillas", pero el horario real la usa para grupos de 38.
 */
const CATALOGO_SALONES: Salon[] = [
  { id: 'E45-201', edificio: 'E45', tipo: 'aula', capacidad: 40, capacidadPorConfirmar: true, computadoras: false, proyector: true, ocupado: [] },
  { id: 'E45-301', edificio: 'E45', tipo: 'aula', capacidad: 42, computadoras: false, proyector: true, ocupado: [] },
  { id: 'E1-101', edificio: 'E1', tipo: 'aula', capacidad: 25, computadoras: false, proyector: true, ocupado: [] },
  { id: 'E45-LAB ISYTE', edificio: 'E45', tipo: 'computo', capacidad: 26, computadoras: true, proyector: true, ocupado: [] },
  { id: 'E45-LR', edificio: 'E45', tipo: 'computo', capacidad: 20, computadoras: true, proyector: true, ocupado: [] },
  { id: 'E40-DIBA', edificio: 'E40', tipo: 'computo', capacidad: 22, computadoras: true, proyector: true, ocupado: [] },
  { id: 'E40-DIBB', edificio: 'E40', tipo: 'computo', capacidad: 22, computadoras: true, proyector: true, ocupado: [] },
  { id: 'E40-DIBC', edificio: 'E40', tipo: 'computo', capacidad: 20, computadoras: true, proyector: true, ocupado: [] },
  { id: 'E34-SALA A', edificio: 'E34', tipo: 'computo', capacidad: 18, computadoras: true, proyector: true, ocupado: [] },
  { id: 'E34-SALAE', edificio: 'E34', tipo: 'computo', capacidad: 14, computadoras: true, proyector: true, ocupado: [] },
  {
    id: 'Virtual',
    edificio: 'Virtual',
    tipo: 'aula',
    capacidad: 0, // se ignora: el salón virtual no tiene límite de capacidad
    // Las materias piden proyector; en línea se cubre con la pantalla compartida.
    computadoras: false,
    proyector: true,
    ocupado: [],
    virtual: true,
  },
]

/** Restricciones obligatorias. Actividades ISyTE va a distinta hora según el turno del grupo. */
function catalogoRestricciones(grupos: Grupo[]): Restriccion[] {
  const delTurno = (turno: Grupo['turno']) => grupos.filter((g) => g.turno === turno).map((g) => g.id)
  return [
    { id: 'hora-universitaria-1', nombre: 'Hora universitaria', dias: ['jue'], desde: 11, hasta: 12, tipo: 'obligatoria', aplicaA: { tipo: 'todos' } },
    { id: 'hora-universitaria-2', nombre: 'Hora universitaria', dias: ['jue'], desde: 16, hasta: 17, tipo: 'obligatoria', aplicaA: { tipo: 'todos' } },
    { id: 'actividades-isyte-matutino', nombre: 'Actividades ISyTE', dias: ['jue'], desde: 10, hasta: 11, tipo: 'obligatoria', aplicaA: { tipo: 'grupos', ids: delTurno('matutino') } },
    { id: 'actividades-isyte-vespertino', nombre: 'Actividades ISyTE', dias: ['jue'], desde: 16, hasta: 17, tipo: 'obligatoria', aplicaA: { tipo: 'grupos', ids: delTurno('vespertino') } },
  ]
}

/**
 * Clases publicadas con "Grupo 1" y "Grupo 2" a la misma hora que en realidad fueron una sola clase del
 * grupo completo. Se importan como un solo bloque sin subgrupo, en el salón indicado.
 */
const CLASES_COMBINADAS: { grupo: string; nombre: string; letra: 'C' | 'L' | 'T'; salon: string }[] = [
  // Miércoles de 9 a 11, publicada en E40-DIBA (Grupo 1) y E40-DIBB (Grupo 2).
  { grupo: '931', nombre: 'Programación Estructurada', letra: 'L', salon: 'E40-DIBA' },
]

const COMPONENTE_POR_LETRA: Record<string, Componente> = { C: 'HC', L: 'HL', T: 'HT' }
const CAMPO: Record<Componente, 'hc' | 'hl' | 'ht'> = { HC: 'hc', HL: 'hl', HT: 'ht' }
const ORDEN_COMPONENTES: Componente[] = ['HC', 'HT', 'HL']

// ---------------------------------------------------------------------------
// Lectura y validación del CSV
// ---------------------------------------------------------------------------

interface Bloque {
  fila: number
  grupo: string
  nombre: string
  componente: Componente
  dia: Dia
  inicio: number
  fin: number
  salon: string
  subgrupo?: 1 | 2
}

const catalogoPorId = new Map(CATALOGO_SALONES.map((s) => [s.id, s]))
const grupoPorId = new Map(base.grupos.map((g) => [g.id, g]))

const errores: string[] = []
const lineas = readFileSync(rutaCsv, 'utf8').trim().split(/\r?\n/)
const bloques: Bloque[] = lineas.slice(1).map((linea, i) => {
  const fila = i + 2
  const [grupo, nombre, letra, dia, inicio, fin, salon, subgrupo] = linea.split(',').map((c) => c.trim())
  const bloque: Bloque = {
    fila,
    grupo,
    nombre,
    componente: COMPONENTE_POR_LETRA[letra],
    dia: dia as Dia,
    inicio: Number(inicio),
    fin: Number(fin),
    salon,
    ...(subgrupo ? { subgrupo: Number(subgrupo) as 1 | 2 } : {}),
  }
  if (!grupoPorId.has(grupo)) errores.push(`fila ${fila}: el grupo ${grupo} no existe en la instancia`)
  if (!bloque.componente) errores.push(`fila ${fila}: componente "${letra}" no es C, L ni T`)
  if (!DIAS.includes(bloque.dia)) errores.push(`fila ${fila}: día "${dia}" no válido`)
  if (!(bloque.fin > bloque.inicio)) errores.push(`fila ${fila}: el bloque termina antes de empezar`)
  if (!catalogoPorId.has(salon)) errores.push(`fila ${fila}: el salón ${salon} no está en el catálogo`)
  if (subgrupo && subgrupo !== '1' && subgrupo !== '2') errores.push(`fila ${fila}: subgrupo "${subgrupo}" no es 1 ni 2`)
  return bloque
})
if (errores.length) throw new Error(`El CSV tiene errores:\n${errores.join('\n')}`)

// ---------------------------------------------------------------------------
// Interpretación de los subgrupos publicados (ver el encabezado)
// ---------------------------------------------------------------------------

const llave = (grupo: string, nombre: string, componente: Componente) => `${grupo}|${nombre}|${componente}`
const delComponente = (k: string) => bloques.filter((b) => llave(b.grupo, b.nombre, b.componente) === k)

/** Componentes que el horario marca con subgrupo y se importan como grupo completo, con el motivo. */
const comoCompleto: { k: string; motivo: string }[] = []

for (const c of CLASES_COMBINADAS) {
  const k = llave(c.grupo, c.nombre, COMPONENTE_POR_LETRA[c.letra])
  const propios = delComponente(k)
  const a = propios.filter((b) => b.subgrupo === 1)
  const b2 = propios.filter((b) => b.subgrupo === 2)
  const mismaHora =
    a.length > 0 &&
    a.length === b2.length &&
    a.length + b2.length === propios.length &&
    a.every((x) => b2.some((y) => y.dia === x.dia && y.inicio === x.inicio && y.fin === x.fin))
  if (!mismaHora) throw new Error(`Clase combinada ${k}: se esperaban Grupo 1 y Grupo 2 a la misma hora`)
  for (const x of a) {
    delete x.subgrupo
    x.salon = c.salon
  }
  for (const y of b2) bloques.splice(bloques.indexOf(y), 1)
  comoCompleto.push({ k, motivo: `Grupo 1 y Grupo 2 a la misma hora: una sola clase en ${c.salon}` })
}

for (const k of new Set(bloques.filter((b) => b.subgrupo).map((b) => llave(b.grupo, b.nombre, b.componente)))) {
  const propios = delComponente(k)
  const publicados = new Set(propios.map((b) => b.subgrupo))
  if (publicados.size !== 1) continue
  const [s] = publicados
  if (s === undefined) continue
  for (const b of propios) delete b.subgrupo
  comoCompleto.push({ k, motivo: `solo se publicó el Grupo ${s}` })
}

// Salones permitidos: los del catálogo que aparecen en el horario real.
const usados = new Set(bloques.map((b) => b.salon))
const salones = CATALOGO_SALONES.filter((s) => usados.has(s.id))
const salonPorId = new Map(salones.map((s) => [s.id, s]))

// ---------------------------------------------------------------------------
// Horas por grupo, materia y componente
// ---------------------------------------------------------------------------

/** Para cada grupo + materia + componente: horas publicadas por subgrupo (0 = sin subgrupo). */
const horasPublicadas = new Map<string, Map<0 | 1 | 2, number>>()
for (const b of bloques) {
  const k = llave(b.grupo, b.nombre, b.componente)
  const porSubgrupo = horasPublicadas.get(k) ?? new Map<0 | 1 | 2, number>()
  porSubgrupo.set(b.subgrupo ?? 0, (porSubgrupo.get(b.subgrupo ?? 0) ?? 0) + b.fin - b.inicio)
  horasPublicadas.set(k, porSubgrupo)
}

/** Horas del componente (por subgrupo, si los hay) y subgrupos publicados. */
function horasDe(grupo: string, nombre: string, componente: Componente): { horas: number; subgrupos: Subgrupos } {
  const porSubgrupo = horasPublicadas.get(llave(grupo, nombre, componente))
  if (!porSubgrupo) return { horas: 0, subgrupos: 1 }
  if (porSubgrupo.has(0)) {
    if (porSubgrupo.size > 1) errores.push(`${grupo} ${nombre} ${componente}: mezcla bloques con subgrupo y sin subgrupo`)
    return { horas: porSubgrupo.get(0)!, subgrupos: 1 }
  }
  // Después de la interpretación, solo quedan con subgrupo los componentes con los dos publicados.
  const valores = [...new Set(porSubgrupo.values())]
  if (valores.length > 1) {
    errores.push(`${grupo} ${nombre} ${componente}: los subgrupos tienen horas distintas (${[...porSubgrupo].map(([s, h]) => `subgrupo ${s}: ${h} h`).join(', ')})`)
  }
  return { horas: valores[0], subgrupos: 2 }
}

// Grupos y materias en orden de aparición en el CSV.
const materiasPorGrupo = new Map<string, string[]>()
for (const b of bloques) {
  const lista = materiasPorGrupo.get(b.grupo) ?? []
  if (!lista.includes(b.nombre)) lista.push(b.nombre)
  materiasPorGrupo.set(b.grupo, lista)
}
const nombres = [...new Set(bloques.map((b) => b.nombre))]

// ---------------------------------------------------------------------------
// Materias (una sola definición por materia)
// ---------------------------------------------------------------------------

/** Quita acentos y palabras vacías: "Base de Datos" → "base-datos". */
function slug(nombre: string): string {
  const vacias = new Set(['a', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'para', 'y'])
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !vacias.has(p))
    .join('-')
}

// Si una materia real se llama igual que una de la instancia actual, conserva su id.
const idPorNombre = new Map(base.materias.map((m) => [m.nombre, m.id]))

const materias: Materia[] = []
for (const nombre of nombres) {
  const grupos = [...materiasPorGrupo].filter(([, lista]) => lista.includes(nombre)).map(([g]) => g)
  const semestres = [...new Set(grupos.map((g) => grupoPorId.get(g)!.semestre))]
  if (semestres.length > 1) errores.push(`${nombre}: la cursan grupos de semestres distintos (${grupos.join(', ')})`)

  const horas = { hc: 0, hl: 0, ht: 0 }
  for (const componente of ORDEN_COMPONENTES) {
    const porGrupo = grupos.map((g) => ({ g, ...horasDe(g, nombre, componente) }))
    const distintas = new Set(porGrupo.map((x) => x.horas))
    if (distintas.size > 1) {
      errores.push(`${nombre} ${componente}: horas distintas por grupo (${porGrupo.map((x) => `${x.g}: ${x.horas} h`).join(', ')})`)
    }
    horas[CAMPO[componente]] = porGrupo[0].horas
  }

  const id = idPorNombre.get(nombre) ?? slug(nombre)
  if (materias.some((m) => m.id === id)) errores.push(`${nombre}: el id ${id} ya lo usa otra materia`)
  materias.push({
    id,
    nombre,
    semestre: Math.min(...semestres),
    ...horas,
    // Solo el componente HL pide computadoras (ver Materia.requiereComputo).
    requiereComputo: horas.hl > 0,
    requiereProyector: true,
  })
}
if (errores.length) throw new Error(`No se puede definir cada materia una sola vez:\n${errores.join('\n')}`)

materias.sort((a, b) => a.semestre - b.semestre)
const idDe = new Map(materias.map((m) => [m.nombre, m.id]))
const materiaPorId = new Map(materias.map((m) => [m.id, m]))

// ---------------------------------------------------------------------------
// Grupos y asignaciones
// ---------------------------------------------------------------------------

const grupos: Grupo[] = base.grupos.map((g) => ({ ...g, materias: (materiasPorGrupo.get(g.id) ?? []).map((n) => idDe.get(n)!) }))

/** Asignaciones de la instancia (subgrupos solo por capacidad) y del horario publicado. */
const asignaciones: Asignacion[] = []
const asignacionesPublicadas: Asignacion[] = []

for (const grupo of grupos) {
  for (const idMateria of grupo.materias) {
    const materia = materiaPorId.get(idMateria)!
    for (const componente of ORDEN_COMPONENTES) {
      const { horas, subgrupos: publicados } = horasDe(grupo.id, materia.nombre, componente)
      if (horas === 0) continue
      const necesarios = subgruposNecesarios(materia, componente, grupo.alumnos, salones)
      if (necesarios === null) {
        errores.push(`${grupo.id} ${materia.nombre} ${componente}: ni la mitad del grupo (${alumnosPorBloque(grupo.alumnos, 2)}) cabe en un salón que cumpla`)
        continue
      }
      const subgrupos: Subgrupos = necesarios
      const asignacion = (n: Subgrupos): Asignacion => ({
        grupo: grupo.id,
        materia: idMateria,
        componente,
        profesor: null,
        ...(n === 2 ? { subgrupos: n } : {}),
      })
      asignaciones.push(asignacion(subgrupos))
      asignacionesPublicadas.push(asignacion(publicados))
    }
  }
}
if (errores.length) throw new Error(`La instancia no tiene solución por capacidad:\n${errores.join('\n')}`)

// ---------------------------------------------------------------------------
// Clases
// ---------------------------------------------------------------------------

const contador = new Map<string, number>()
const clases: Clase[] = bloques.map((b) => {
  const materia = idDe.get(b.nombre)!
  const prefijo = `${b.grupo}-${materia}-${b.componente}${b.subgrupo ? `-g${b.subgrupo}` : ''}`
  const n = (contador.get(prefijo) ?? 0) + 1
  contador.set(prefijo, n)
  return {
    id: `${prefijo}-${n}`,
    grupo: b.grupo,
    materia,
    componente: b.componente,
    ...(b.subgrupo ? { subgrupo: b.subgrupo } : {}),
    profesor: null,
    salon: b.salon,
    dia: b.dia,
    hora: b.inicio,
    duracion: b.fin - b.inicio,
    // Las clases en salón virtual entran como fijas: así quedan exentas de la regla de horario.
    fija: salonPorId.get(b.salon)!.virtual === true,
  }
})

// Los parámetros del algoritmo son siempre los valores por defecto del modelo.
const configuracion = {
  ...base.configuracion,
  pesos: { ...PESOS_POR_DEFECTO, ...base.configuracion.pesos },
  algoritmo: { ...ALGORITMO_POR_DEFECTO },
}
const instancia: Proyecto = {
  configuracion,
  materias,
  grupos,
  asignaciones,
  profesores: base.profesores,
  salones,
  restricciones: catalogoRestricciones(grupos),
  horario: clases.filter((c) => c.fija),
}
const real: Proyecto = { ...instancia, asignaciones: asignacionesPublicadas, horario: clases }

// ---------------------------------------------------------------------------
// Escritura (un elemento por línea para que el diff sea legible)
// ---------------------------------------------------------------------------

function enLinea(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(enLinea).join(', ')}]`
  if (valor && typeof valor === 'object') {
    const campos = Object.entries(valor).map(([k, v]) => `${JSON.stringify(k)}: ${enLinea(v)}`)
    return campos.length ? `{ ${campos.join(', ')} }` : '{}'
  }
  return JSON.stringify(valor)
}

function formatear(proyecto: Proyecto): string {
  const secciones = Object.entries(proyecto).map(([clave, valor]) => {
    let cuerpo: string
    if (Array.isArray(valor)) cuerpo = valor.length ? `[\n    ${valor.map(enLinea).join(',\n    ')}\n  ]` : '[]'
    else cuerpo = `{\n${Object.entries(valor).map(([k, v]) => `    ${JSON.stringify(k)}: ${enLinea(v)}`).join(',\n')}\n  }`
    return `  ${JSON.stringify(clave)}: ${cuerpo}`
  })
  return `{\n${secciones.join(',\n')}\n}\n`
}

writeFileSync(rutaInstancia, formatear(instancia), 'utf8')
writeFileSync(rutaReal, formatear(real), 'utf8')

// ---------------------------------------------------------------------------
// Reporte: horas por grupo
// ---------------------------------------------------------------------------

const { dias, horaInicio, horaFin } = configuracion
const horasSemana = dias.length * (horaFin - horaInicio)
console.log(`Escritos ${path.relative(process.cwd(), rutaInstancia)} y ${path.relative(process.cwd(), rutaReal)}`)
console.log(
  `${materias.length} materias, ${asignaciones.length} asignaciones, ${salones.length} salones, ` +
    `${clases.length} clases publicadas (${instancia.horario.length} fija en salón virtual)\n`,
)

const horasMateria = (a: Asignacion) => materiaPorId.get(a.materia)![CAMPO[a.componente]]
const filas = grupos.map((g) => {
  const propias = asignaciones.filter((a) => a.grupo === g.id)
  const porAlumno = propias.reduce((s, a) => s + horasMateria(a), 0)
  const salon = propias.reduce((s, a) => s + horasMateria(a) * (a.subgrupos ?? 1), 0)
  const publicadas = clases.filter((c) => c.grupo === g.id).reduce((s, c) => s + c.duracion, 0)
  return {
    grupo: g.id,
    alumnos: g.alumnos,
    materias: g.materias.length,
    'en 2 subgrupos': propias.filter((a) => a.subgrupos === 2).length,
    'horas por alumno': porAlumno,
    'horas-salón': salon,
    'horas-salón publicadas': publicadas,
    'diferencia': salon - publicadas,
  }
})
const total = (campo: keyof (typeof filas)[number]) => filas.reduce((s, f) => s + Number(f[campo]), 0)

console.log(`Horas por semana de cada grupo (la semana tiene ${horasSemana} casillas por grupo):`)
console.log('- horas por alumno: lo que cursa un alumno; un componente en subgrupos cuenta una vez.')
console.log('- horas-salón: lo que ocupa el grupo en salones; un componente en subgrupos cuenta dos veces.')
console.log('- diferencia: horas-salón de la instancia que no están en el horario publicado (componentes que')
console.log('  la instancia divide por capacidad y que se publicaron con el grupo completo).')
console.table([
  ...filas,
  {
    grupo: 'total',
    alumnos: total('alumnos'),
    materias: materias.length,
    'en 2 subgrupos': total('en 2 subgrupos'),
    'horas por alumno': total('horas por alumno'),
    'horas-salón': total('horas-salón'),
    'horas-salón publicadas': total('horas-salón publicadas'),
    'diferencia': total('diferencia'),
  },
])
for (const c of clases.filter((c) => salonPorId.get(c.salon)!.virtual)) {
  console.log(`Incluye ${c.duracion} h en salón virtual: ${c.grupo} ${c.materia} ${c.componente}, ${c.dia} de ${c.hora} a ${c.hora + c.duracion}.`)
}

// ---------------------------------------------------------------------------
// Reporte: componentes divididos y revisión de capacidad
// ---------------------------------------------------------------------------

console.log('\nMarcas de subgrupo del horario publicado que se importan como grupo completo:')
for (const { k, motivo } of comoCompleto) console.log(`- ${k.replaceAll('|', ' ')}: ${motivo}`)
const divididosPublicados = asignacionesPublicadas.filter((a) => a.subgrupos === 2)
console.log(`Divididos en el horario publicado (los dos subgrupos): ${divididosPublicados.map((a) => `${a.grupo} ${a.materia} ${a.componente}`).join(', ') || 'ninguno'}`)

console.log('\nComponentes en 2 subgrupos por grupo en la instancia (solo por capacidad):')
for (const g of grupos) {
  const divididos = asignaciones.filter((a) => a.grupo === g.id && a.subgrupos === 2)
  const lista = divididos.map((a) => `${a.materia} ${a.componente}`)
  console.log(`- ${g.id} (${g.alumnos} alumnos, ${alumnosPorBloque(g.alumnos, 2)} por subgrupo): ${divididos.length} — ${lista.length ? lista.join(', ') : 'ninguno'}`)
}

interface Demanda {
  asignacion: Asignacion
  alumnos: number
  /** Horas-salón: horas del componente por número de subgrupos. */
  horas: number
  candidatos: Salon[]
}
const fisicos = salones.filter((s) => !s.virtual)
const horasLibres = (s: Salon) => horasSemana - s.ocupado.length
const demandas: Demanda[] = asignaciones.map((a) => {
  const materia = materiaPorId.get(a.materia)!
  const alumnos = alumnosPorBloque(grupoPorId.get(a.grupo)!.alumnos, a.subgrupos ?? 1)
  return {
    asignacion: a,
    alumnos,
    horas: horasMateria(a) * (a.subgrupos ?? 1),
    candidatos: fisicos.filter((s) => salonCumple(s, materia, a.componente, alumnos)),
  }
})

// La clase virtual fija no compite por salones físicos.
const horasFijasVirtuales = new Map<string, number>()
for (const c of instancia.horario) {
  const k = `${c.grupo}|${c.materia}|${c.componente}`
  horasFijasVirtuales.set(k, (horasFijasVirtuales.get(k) ?? 0) + c.duracion)
}
for (const d of demandas) {
  const a = d.asignacion
  d.horas -= horasFijasVirtuales.get(`${a.grupo}|${a.materia}|${a.componente}`) ?? 0
}

const esComputo = (d: Demanda) => d.asignacion.componente === 'HL' && materiaPorId.get(d.asignacion.materia)!.requiereComputo
const umbrales = [...new Set(demandas.map((d) => d.alumnos))].sort((a, b) => a - b)
const revision = (etiqueta: string, filtro: (d: Demanda) => boolean, salonSirve: (s: Salon) => boolean) =>
  umbrales
    .map((t) => {
      const demanda = demandas.filter((d) => filtro(d) && d.alumnos >= t && d.horas > 0).reduce((s, d) => s + d.horas, 0)
      const salonesUmbral = fisicos.filter((s) => salonSirve(s) && s.capacidad >= t)
      const oferta = salonesUmbral.reduce((s, x) => s + horasLibres(x), 0)
      return { bloques: etiqueta, 'alumnos o más': t, 'horas-salón pedidas': demanda, salones: salonesUmbral.length, 'horas-salón disponibles': oferta, alcanza: demanda <= oferta ? 'sí' : 'NO' }
    })
    .filter((f) => f['horas-salón pedidas'] > 0)

const sinSalon = demandas.filter((d) => d.candidatos.length === 0)
console.log('\nRevisión de capacidad (condición necesaria, no suficiente):')
console.log(`- Bloques sin ningún salón que cumpla: ${sinSalon.length ? sinSalon.map((d) => `${d.asignacion.grupo} ${d.asignacion.materia} ${d.asignacion.componente}`).join(', ') : 'ninguno'}.`)
console.log('- Por umbral de alumnos, horas-salón que piden los bloques de ese tamaño o más contra las que ofrecen los salones que caben:')
const tabla = [
  ...revision('HL con cómputo', esComputo, (s) => s.computadoras),
  ...revision('todos', () => true, (s) => s.proyector),
]
console.table(tabla)

const unicos = new Map<string, Demanda[]>()
for (const d of demandas.filter((d) => d.candidatos.length === 1 && d.horas > 0)) {
  const id = d.candidatos[0].id
  unicos.set(id, [...(unicos.get(id) ?? []), d])
}
for (const [id, lista] of unicos) {
  const horas = lista.reduce((s, d) => s + d.horas, 0)
  const salon = salonPorId.get(id)!
  console.log(`- Solo caben en ${id} (${salon.capacidad}): ${lista.map((d) => `${d.asignacion.grupo} ${d.asignacion.materia} ${d.asignacion.componente}`).join(', ')}. Suman ${horas} de sus ${horasLibres(salon)} h.`)
}
const porConfirmar = fisicos.filter((s) => s.capacidadPorConfirmar)
if (porConfirmar.length) console.log(`- Capacidad por confirmar: ${porConfirmar.map((s) => `${s.id} (${s.capacidad})`).join(', ')}.`)
if (tabla.some((f) => f.alcanza === 'NO')) process.exitCode = 1
