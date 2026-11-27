// Genera datos sintéticos de profesores y asignaciones a partir de la instancia base.
//
// Uso: npm run generar:sintetico [-- entrada.json salida.json]
// Por defecto lee datos/isyte-2026-2.json y escribe datos/sintetico.json.
//
// El resultado es determinista: usa una semilla fija, así que cada corrida produce el mismo archivo.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  DIAS,
  type Asignacion,
  type Casilla,
  type Componente,
  type Dia,
  type Hora,
  type Profesor,
  type Proyecto,
  type Subgrupos,
} from '../src/modelo/index.ts'

const SEMILLA = 20262
const NUM_PROFESORES = 15
const MAX_MATERIAS_POR_PROFESOR = 8
/** Fracción de sus horas disponibles que se le puede asignar a un profesor (deja holgura al algoritmo). */
const FRACCION_CARGA = 0.5

const raiz = path.resolve(import.meta.dirname, '..')
const entrada = path.resolve(process.argv[2] ?? path.join(raiz, 'datos', 'isyte-2026-2.json'))
const salida = path.resolve(process.argv[3] ?? path.join(raiz, 'datos', 'sintetico.json'))

// ---------------------------------------------------------------------------
// Generador aleatorio con semilla (mulberry32)
// ---------------------------------------------------------------------------

function crearAleatorio(semilla: number) {
  let estado = semilla >>> 0
  const siguiente = () => {
    estado = (estado + 0x6d2b79f5) >>> 0
    let t = estado
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    siguiente,
    /** Entero en [min, max], ambos incluidos. */
    entero: (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1)),
    elegir: <T>(lista: readonly T[]): T => lista[Math.floor(siguiente() * lista.length)],
    probabilidad: (p: number) => siguiente() < p,
    barajar: <T>(lista: T[]): T[] => {
      for (let i = lista.length - 1; i > 0; i--) {
        const j = Math.floor(siguiente() * (i + 1))
        ;[lista[i], lista[j]] = [lista[j], lista[i]]
      }
      return lista
    },
  }
}

const azar = crearAleatorio(SEMILLA)

// ---------------------------------------------------------------------------
// Profesores
// ---------------------------------------------------------------------------

type Perfil = 'matutino' | 'vespertino' | 'mixto'

const proyecto = JSON.parse(readFileSync(entrada, 'utf8')) as Proyecto
const { dias, horaInicio, horaFin } = proyecto.configuracion
const HORA_CORTE = 14 // separa mañana y tarde

const clave = (dia: Dia, hora: Hora) => `${dia}-${hora}`

function rango(desde: Hora, hasta: Hora): Hora[] {
  const horas: Hora[] = []
  for (let h = desde; h < hasta; h++) horas.push(h)
  return horas
}

/** Ordena casillas por día de la semana y hora. */
function ordenarCasillas(casillas: Casilla[]): Casilla[] {
  return casillas.sort((a, b) => DIAS.indexOf(a[0]) - DIAS.indexOf(b[0]) || a[1] - b[1])
}

function generarProfesor(id: string, perfil: Perfil): Profesor {
  const ocupado = new Set<string>()
  const ocupar = (dia: Dia, desde: Hora, hasta: Hora) => {
    for (const h of rango(Math.max(desde, horaInicio), Math.min(hasta, horaFin))) ocupado.add(clave(dia, h))
  }

  if (perfil === 'matutino') {
    // Trabaja fuera por la tarde: solo puede dar clase en la mañana.
    for (const dia of dias) ocupar(dia, HORA_CORTE, horaFin)
    // Algún día además entra tarde.
    if (azar.probabilidad(0.5)) ocupar(azar.elegir(dias), horaInicio, horaInicio + azar.entero(1, 2))
  } else if (perfil === 'vespertino') {
    // Trabaja fuera por la mañana: solo puede dar clase en la tarde.
    for (const dia of dias) ocupar(dia, horaInicio, HORA_CORTE)
    // Algún día además sale temprano.
    if (azar.probabilidad(0.5)) ocupar(azar.elegir(dias), horaFin - azar.entero(1, 3), horaFin)
  } else {
    // Bloques sueltos de 2 a 4 horas ocupadas en algunos días.
    for (const dia of dias) {
      if (azar.probabilidad(0.5)) {
        const duracion = azar.entero(2, 4)
        const inicio = azar.entero(horaInicio, horaFin - duracion)
        ocupar(dia, inicio, inicio + duracion)
      }
    }
    // Algunos no vienen un día completo.
    if (azar.probabilidad(0.3)) ocupar(azar.elegir(dias), horaInicio, horaFin)
  }

  // "Prefiere no": de 0 a 5 casillas libres, sobre todo a primera y última hora.
  const prefiereNo = new Set<string>()
  const extremos = [horaInicio, horaFin - 2, horaFin - 1]
  const cuantas = azar.entero(0, 5)
  for (let intento = 0; prefiereNo.size < cuantas && intento < 50; intento++) {
    const dia = azar.elegir(dias)
    const hora = azar.probabilidad(0.6) ? azar.elegir(extremos) : azar.entero(horaInicio, horaFin - 1)
    const k = clave(dia, hora)
    if (!ocupado.has(k)) prefiereNo.add(k)
  }

  const aCasillas = (claves: Set<string>) =>
    ordenarCasillas(
      [...claves].map((k) => {
        const [dia, hora] = k.split('-')
        return [dia as Dia, Number(hora)] as Casilla
      }),
    )

  const profesor: Profesor = { id, ocupado: aCasillas(ocupado), prefiereNo: aCasillas(prefiereNo) }
  if (azar.probabilidad(0.4)) profesor.maxHorasDia = azar.entero(4, 6)
  return profesor
}

/** Horas que el profesor puede dar en la semana, considerando ocupado y maxHorasDia. */
function horasDisponibles(profesor: Profesor): number {
  let total = 0
  for (const dia of dias) {
    const ocupadas = profesor.ocupado.filter(([d]) => d === dia).length
    const libres = horaFin - horaInicio - ocupadas
    total += Math.min(libres, profesor.maxHorasDia ?? Infinity)
  }
  return total
}

const perfiles = azar.barajar<Perfil>([
  ...Array<Perfil>(4).fill('matutino'),
  ...Array<Perfil>(4).fill('vespertino'),
  ...Array<Perfil>(NUM_PROFESORES - 8).fill('mixto'),
])

const profesores = perfiles.map((perfil, i) => generarProfesor(`P${String(i + 1).padStart(2, '0')}`, perfil))

// ---------------------------------------------------------------------------
// Asignaciones
// ---------------------------------------------------------------------------

interface Carga {
  horas: number
  limite: number
  /** Cursos (grupo + materia) que imparte, al menos en un componente. */
  cursos: Set<string>
  /** Materias que imparte en cualquier grupo. */
  materias: Set<string>
}

const cargas = new Map<string, Carga>(
  profesores.map((p) => [
    p.id,
    { horas: 0, limite: Math.floor(horasDisponibles(p) * FRACCION_CARGA), cursos: new Set(), materias: new Set() },
  ]),
)

const asignaciones: Asignacion[] = []
const COMPONENTES: { componente: Componente; campo: 'hc' | 'hl' | 'ht' }[] = [
  { componente: 'HC', campo: 'hc' },
  { componente: 'HT', campo: 'ht' },
  { componente: 'HL', campo: 'hl' },
]

// Un laboratorio se divide en 2 subgrupos si el grupo no cabe en la sala de cómputo más grande.
const capacidadComputo = Math.max(
  0,
  ...proyecto.salones.filter((s) => s.computadoras).map((s) => s.capacidad),
)
const materiasPorId = new Map(proyecto.materias.map((m) => [m.id, m]))

for (const grupo of proyecto.grupos) {
  for (const idMateria of grupo.materias) {
    const materia = materiasPorId.get(idMateria)
    if (!materia) throw new Error(`El grupo ${grupo.id} tiene la materia ${idMateria}, que no existe`)
    const curso = `${grupo.id}/${materia.id}`
    for (const { componente, campo } of COMPONENTES) {
      const subgrupos: Subgrupos = componente === 'HL' && grupo.alumnos > capacidadComputo ? 2 : 1
      // Con subgrupos a horas distintas el profesor da el laboratorio dos veces: se cuenta doble.
      const horas = materia[campo] * subgrupos
      if (horas === 0) continue

      let mejor: { id: string; puntaje: number } | null = null
      for (const profesor of profesores) {
        const carga = cargas.get(profesor.id)!
        const yaImparteCurso = carga.cursos.has(curso)
        if (!yaImparteCurso && carga.cursos.size >= MAX_MATERIAS_POR_PROFESOR) continue
        if (carga.horas + horas > carga.limite) continue

        // Menor puntaje = mejor candidato. Se reparte la carga, con algo de azar y afinidad:
        // la clase y el taller suelen ir con el mismo profesor; el laboratorio, a veces.
        let puntaje = carga.horas + azar.siguiente() * 4
        if (yaImparteCurso) puntaje -= componente === 'HL' ? 1 : 8
        if (carga.materias.has(materia.id)) puntaje -= 4
        if (!mejor || puntaje < mejor.puntaje) mejor = { id: profesor.id, puntaje }
      }

      if (!mejor) throw new Error(`Ningún profesor puede tomar ${curso} ${componente}`)
      const carga = cargas.get(mejor.id)!
      carga.horas += horas
      carga.cursos.add(curso)
      carga.materias.add(materia.id)
      asignaciones.push({
        grupo: grupo.id,
        materia: materia.id,
        componente,
        profesor: mejor.id,
        ...(subgrupos === 2 ? { subgrupos } : {}),
      })
    }
  }
}

// ---------------------------------------------------------------------------
// Salida
// ---------------------------------------------------------------------------

const resultado: Proyecto = { ...proyecto, profesores, asignaciones, horario: [] }

// Casillas en una sola línea (["lun", 7]) para que el archivo sea legible.
const json = JSON.stringify(resultado, null, 2).replace(/\[\s+("\w+"),\s+(\d+)\s+\]/g, '[$1, $2]')
writeFileSync(salida, json + '\n', 'utf8')

console.log(`Escrito ${path.relative(process.cwd(), salida)}`)
console.log(`${profesores.length} profesores, ${asignaciones.length} asignaciones\n`)
console.table(
  profesores.map((p, i) => {
    const carga = cargas.get(p.id)!
    return {
      profesor: p.id,
      perfil: perfiles[i],
      materias: carga.cursos.size,
      horas: carga.horas,
      disponibles: horasDisponibles(p),
      maxHorasDia: p.maxHorasDia ?? '-',
      prefiereNo: p.prefiereNo.length,
    }
  }),
)
