// Importa el horario real transcrito (datos/horarios-reales.csv) y regenera dos archivos:
//
// - datos/isyte-2026-2.json: la instancia base, con las materias reales en lugar de las del mapa
//   curricular, una asignación sin profesor por cada componente, el salón Virtual y, en `horario`,
//   solo las clases fijas en salón virtual.
// - datos/horario-real.json: la misma instancia con todas las clases publicadas en `horario`.
//
// Uso: npm run importar:real
//
// Lee la configuración, los grupos (alumnos y turno), los salones y las restricciones de la instancia
// actual, así que se puede volver a correr sin perder nada. Si una materia tiene horas distintas en dos
// grupos, o un laboratorio tiene horas distintas en sus dos subgrupos, se detiene y lo reporta.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  DIAS,
  type Asignacion,
  type Clase,
  type Componente,
  type Dia,
  type Grupo,
  type Materia,
  type Proyecto,
  type Salon,
  type Subgrupos,
} from '../src/modelo/index.ts'

const raiz = path.resolve(import.meta.dirname, '..')
const rutaCsv = path.join(raiz, 'datos', 'horarios-reales.csv')
const rutaInstancia = path.join(raiz, 'datos', 'isyte-2026-2.json')
const rutaReal = path.join(raiz, 'datos', 'horario-real.json')

const base = JSON.parse(readFileSync(rutaInstancia, 'utf8')) as Proyecto

const SALON_VIRTUAL: Salon = {
  id: 'Virtual',
  edificio: 'Virtual',
  tipo: 'aula',
  capacidad: 0, // se ignora: el salón virtual no tiene límite de capacidad
  // Las materias piden proyector; en línea se cubre con la pantalla compartida.
  computadoras: false,
  proyector: true,
  ocupado: [],
  virtual: true,
}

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

const salones = [...base.salones.filter((s) => s.id !== SALON_VIRTUAL.id), SALON_VIRTUAL]
const salonPorId = new Map(salones.map((s) => [s.id, s]))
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
  if (!salonPorId.has(salon)) errores.push(`fila ${fila}: el salón ${salon} no existe en la instancia`)
  if (subgrupo && subgrupo !== '1' && subgrupo !== '2') errores.push(`fila ${fila}: subgrupo "${subgrupo}" no es 1 ni 2`)
  if (subgrupo && bloque.componente !== 'HL') errores.push(`fila ${fila}: solo los laboratorios llevan subgrupo`)
  return bloque
})
if (errores.length) throw new Error(`El CSV tiene errores:\n${errores.join('\n')}`)

// ---------------------------------------------------------------------------
// Horas por grupo, materia y componente
// ---------------------------------------------------------------------------

/** Para cada grupo + materia + componente: horas publicadas por subgrupo (0 = sin subgrupo). */
const horasPublicadas = new Map<string, Map<0 | 1 | 2, number>>()
const llave = (grupo: string, nombre: string, componente: Componente) => `${grupo}|${nombre}|${componente}`
for (const b of bloques) {
  const k = llave(b.grupo, b.nombre, b.componente)
  const porSubgrupo = horasPublicadas.get(k) ?? new Map<0 | 1 | 2, number>()
  porSubgrupo.set(b.subgrupo ?? 0, (porSubgrupo.get(b.subgrupo ?? 0) ?? 0) + b.fin - b.inicio)
  horasPublicadas.set(k, porSubgrupo)
}

/** Horas del componente (por subgrupo, si los hay) y número de subgrupos. */
function horasDe(grupo: string, nombre: string, componente: Componente): { horas: number; subgrupos: Subgrupos } {
  const porSubgrupo = horasPublicadas.get(llave(grupo, nombre, componente))
  if (!porSubgrupo) return { horas: 0, subgrupos: 1 }
  if (porSubgrupo.has(0)) return { horas: porSubgrupo.get(0)!, subgrupos: 1 }
  // Todo laboratorio marcado "Grupo 1" o "Grupo 2" lleva 2 subgrupos, aunque solo se publique uno.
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
    requiereComputo: horas.hl > 0,
    requiereProyector: true,
  })
}
if (errores.length) throw new Error(`No se puede definir cada materia una sola vez:\n${errores.join('\n')}`)

materias.sort((a, b) => a.semestre - b.semestre)
const idDe = new Map(materias.map((m) => [m.nombre, m.id]))

// ---------------------------------------------------------------------------
// Grupos, asignaciones y clases
// ---------------------------------------------------------------------------

const grupos: Grupo[] = base.grupos.map((g) => ({ ...g, materias: (materiasPorGrupo.get(g.id) ?? []).map((n) => idDe.get(n)!) }))

const asignaciones: Asignacion[] = []
for (const grupo of grupos) {
  for (const idMateria of grupo.materias) {
    const nombre = materias.find((m) => m.id === idMateria)!.nombre
    for (const componente of ORDEN_COMPONENTES) {
      const { horas, subgrupos } = horasDe(grupo.id, nombre, componente)
      if (horas === 0) continue
      asignaciones.push({
        grupo: grupo.id,
        materia: idMateria,
        componente,
        profesor: null,
        ...(subgrupos === 2 ? { subgrupos } : {}),
      })
    }
  }
}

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

const instancia: Proyecto = {
  configuracion: base.configuracion,
  materias,
  grupos,
  asignaciones,
  profesores: base.profesores,
  salones,
  restricciones: base.restricciones,
  horario: clases.filter((c) => c.fija),
}
const real: Proyecto = { ...instancia, horario: clases }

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
// Reporte
// ---------------------------------------------------------------------------

const { dias, horaInicio, horaFin } = base.configuracion
console.log(`Escritos ${path.relative(process.cwd(), rutaInstancia)} y ${path.relative(process.cwd(), rutaReal)}`)
console.log(
  `${materias.length} materias, ${asignaciones.length} asignaciones, ${clases.length} clases publicadas ` +
    `(${instancia.horario.length} fija en salón virtual)\n`,
)

const horasMateria = (a: Asignacion) => materias.find((m) => m.id === a.materia)![CAMPO[a.componente]]
const filas = grupos.map((g) => {
  const propias = asignaciones.filter((a) => a.grupo === g.id)
  const delGrupo = clases.filter((c) => c.grupo === g.id)
  const porAlumno = propias.reduce((s, a) => s + horasMateria(a), 0)
  const salon = propias.reduce((s, a) => s + horasMateria(a) * (a.subgrupos ?? 1), 0)
  const publicadas = delGrupo.reduce((s, c) => s + c.duracion, 0)
  return {
    grupo: g.id,
    alumnos: g.alumnos,
    materias: g.materias.length,
    'labs en 2 subgrupos': propias.filter((a) => a.subgrupos === 2).length,
    'horas por alumno': porAlumno,
    'horas-salón': salon,
    'horas-salón publicadas': publicadas,
    'faltan por publicar': salon - publicadas,
  }
})
const total = (campo: keyof (typeof filas)[number]) => filas.reduce((s, f) => s + Number(f[campo]), 0)

console.log(`Horas por semana de cada grupo (la semana tiene ${dias.length * (horaFin - horaInicio)} casillas por grupo):`)
console.log('- horas por alumno: lo que cursa un alumno; un laboratorio en subgrupos cuenta una vez.')
console.log('- horas-salón: lo que ocupa el grupo en salones; un laboratorio en subgrupos cuenta dos veces.')
console.log('- faltan por publicar: horas de subgrupos que no aparecen en las imágenes del horario real.')
console.table([
  ...filas,
  {
    grupo: 'total',
    alumnos: total('alumnos'),
    materias: materias.length,
    'labs en 2 subgrupos': total('labs en 2 subgrupos'),
    'horas por alumno': total('horas por alumno'),
    'horas-salón': total('horas-salón'),
    'horas-salón publicadas': total('horas-salón publicadas'),
    'faltan por publicar': total('faltan por publicar'),
  },
])
const virtuales = clases.filter((c) => salonPorId.get(c.salon)!.virtual)
for (const c of virtuales) {
  console.log(`Incluye ${c.duracion} h en salón virtual: ${c.grupo} ${c.materia} ${c.componente}, ${c.dia} de ${c.hora} a ${c.hora + c.duracion}.`)
}
