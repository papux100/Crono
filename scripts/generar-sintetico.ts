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
  FRANJAS_TURNO,
  subgruposNecesarios,
  type Asignacion,
  type Casilla,
  type Componente,
  type Dia,
  type Hora,
  type Profesor,
  type Proyecto,
  type Turno,
} from '../src/modelo/index.ts'
import { MARGEN_DISPONIBILIDAD, revisarDisponibilidadGrupos, revisarDisponibilidadProfesores } from '../src/algoritmo/factibilidad.ts'

const SEMILLA = 20262
const MAX_MATERIAS_POR_PROFESOR = 8
/** Fracción máxima de sus horas disponibles que se le puede asignar a un profesor (deja holgura al algoritmo). */
const FRACCION_CARGA = 0.6

type Perfil = 'tiempoCompleto' | 'vespertino' | 'matutino' | 'pocaDisponibilidad'

/** Cuántos profesores de cada perfil se generan (18 en total). */
const PERFILES: Record<Perfil, number> = {
  tiempoCompleto: 4, // disponibles toda la semana, con 2 o 3 bloques ocupados
  vespertino: 7, // de asignatura, con trabajo externo en la mañana: de 14 a 21
  matutino: 4, // de asignatura: de 7 a 14
  pocaDisponibilidad: 3, // 2 o 3 días a la semana, de 6 a 8 horas en total
}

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
  const barajar = <T>(lista: T[]): T[] => {
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(siguiente() * (i + 1))
      ;[lista[i], lista[j]] = [lista[j], lista[i]]
    }
    return lista
  }
  return {
    siguiente,
    /** Entero en [min, max], ambos incluidos. */
    entero: (min: number, max: number) => min + Math.floor(siguiente() * (max - min + 1)),
    elegir: <T>(lista: readonly T[]): T => lista[Math.floor(siguiente() * lista.length)],
    probabilidad: (p: number) => siguiente() < p,
    barajar,
  }
}

const azar = crearAleatorio(SEMILLA)

// ---------------------------------------------------------------------------
// Profesores
// ---------------------------------------------------------------------------

const proyecto = JSON.parse(readFileSync(entrada, 'utf8')) as Proyecto
const { dias, horaInicio, horaFin } = proyecto.configuracion

/** Franja de horas [desde, hasta) de cada turno de grupo (las de la regla de turno del modelo). */
const FRANJAS: Record<Turno, readonly [Hora, Hora]> = {
  matutino: FRANJAS_TURNO.matutino,
  vespertino: FRANJAS_TURNO.vespertino,
  libre: [horaInicio, horaFin],
}

const clave = (dia: Dia, hora: Hora) => `${dia}-${hora}`

function rango(desde: Hora, hasta: Hora): Hora[] {
  const horas: Hora[] = []
  for (let h = Math.max(desde, horaInicio); h < Math.min(hasta, horaFin); h++) horas.push(h)
  return horas
}

function aCasillas(claves: Iterable<string>): Casilla[] {
  return [...claves]
    .map((k) => {
      const [dia, hora] = k.split('-')
      return [dia as Dia, Number(hora)] as Casilla
    })
    .sort((a, b) => DIAS.indexOf(a[0]) - DIAS.indexOf(b[0]) || a[1] - b[1])
}

function generarProfesor(id: string, perfil: Perfil): Profesor {
  // Se construyen las casillas libres; `ocupado` es todo lo demás.
  const libres = new Set<string>()
  const liberar = (dia: Dia, desde: Hora, hasta: Hora) => {
    for (const h of rango(desde, hasta)) libres.add(clave(dia, h))
  }

  if (perfil === 'tiempoCompleto') {
    for (const dia of dias) liberar(dia, horaInicio, horaFin)
    // 2 o 3 bloques ocupados (juntas, comisiones, investigación) en días distintos.
    for (const dia of azar.barajar([...dias]).slice(0, azar.entero(2, 3))) {
      const duracion = azar.entero(2, 4)
      const inicio = azar.entero(horaInicio, horaFin - duracion)
      for (const h of rango(inicio, inicio + duracion)) libres.delete(clave(dia, h))
    }
  } else if (perfil === 'vespertino') {
    for (const dia of dias) liberar(dia, ...FRANJAS.vespertino)
  } else if (perfil === 'matutino') {
    for (const dia of dias) liberar(dia, ...FRANJAS.matutino)
  } else {
    // 2 o 3 días, con 6 a 8 horas repartidas en un bloque continuo por día.
    const diasDisponibles = azar.barajar([...dias]).slice(0, azar.entero(2, 3))
    const total = azar.entero(6, 8)
    diasDisponibles.forEach((dia, i) => {
      const horas = Math.floor(total / diasDisponibles.length) + (i < total % diasDisponibles.length ? 1 : 0)
      const inicio = azar.entero(horaInicio, horaFin - horas)
      liberar(dia, inicio, inicio + horas)
    })
  }

  const todas = dias.flatMap((dia) => rango(horaInicio, horaFin).map((h) => clave(dia, h)))
  const ocupado = todas.filter((k) => !libres.has(k))

  // Algunos marcan de 1 a 4 horas libres como "prefiere no".
  const prefiereNo = new Set<string>()
  if (azar.probabilidad(0.6)) {
    const cuantas = azar.entero(1, 4)
    const candidatas = [...libres]
    while (prefiereNo.size < Math.min(cuantas, candidatas.length)) prefiereNo.add(azar.elegir(candidatas))
  }

  const profesor: Profesor = { id, ocupado: aCasillas(ocupado), prefiereNo: aCasillas(prefiereNo) }
  // Algunos (no los de poca disponibilidad) tienen un máximo de horas por día.
  if (perfil !== 'pocaDisponibilidad' && azar.probabilidad(0.35)) profesor.maxHorasDia = azar.entero(4, 6)
  return profesor
}

/** Horas que el profesor puede dar en la franja [desde, hasta), considerando ocupado y maxHorasDia. */
function horasDisponibles(profesor: Profesor, [desde, hasta]: readonly [Hora, Hora] = FRANJAS.libre): number {
  const ocupadas = new Set(profesor.ocupado.map(([d, h]) => clave(d, h)))
  let total = 0
  for (const dia of dias) {
    const libres = rango(desde, hasta).filter((h) => !ocupadas.has(clave(dia, h))).length
    total += Math.min(libres, profesor.maxHorasDia ?? Infinity)
  }
  return total
}

const perfiles = azar.barajar(
  (Object.entries(PERFILES) as [Perfil, number][]).flatMap(([perfil, n]) => Array<Perfil>(n).fill(perfil)),
)
const profesores = perfiles.map((perfil, i) => generarProfesor(`P${String(i + 1).padStart(2, '0')}`, perfil))

// ---------------------------------------------------------------------------
// Asignaciones
// ---------------------------------------------------------------------------

interface Carga {
  horas: number
  /** Horas asignadas en grupos de cada turno. */
  porTurno: Record<Turno, number>
  /** Tope total: FRACCION_CARGA de sus horas disponibles. */
  limite: number
  /** Tope por turno: FRACCION_CARGA de sus horas disponibles en la franja del turno. */
  limitePorTurno: Record<Turno, number>
  /** Cursos (grupo + materia) que imparte, al menos en un componente. */
  cursos: Set<string>
  /** Materias que imparte en cualquier grupo. */
  materias: Set<string>
}

const cargas = new Map<string, Carga>(
  profesores.map((p) => [
    p.id,
    {
      horas: 0,
      porTurno: { matutino: 0, vespertino: 0, libre: 0 },
      limite: Math.floor(horasDisponibles(p) * FRACCION_CARGA),
      limitePorTurno: {
        matutino: Math.floor(horasDisponibles(p, FRANJAS.matutino) * FRACCION_CARGA),
        vespertino: Math.floor(horasDisponibles(p, FRANJAS.vespertino) * FRACCION_CARGA),
        libre: Math.floor(horasDisponibles(p) * FRACCION_CARGA),
      },
      cursos: new Set(),
      materias: new Set(),
    },
  ]),
)

const COMPONENTES: { componente: Componente; campo: 'hc' | 'hl' | 'ht' }[] = [
  { componente: 'HC', campo: 'hc' },
  { componente: 'HT', campo: 'ht' },
  { componente: 'HL', campo: 'hl' },
]

// Los subgrupos salen de las asignaciones de la instancia (en isyte-2026-2.json, del horario real y de la
// regla de capacidad). Si la instancia no trae asignación para un componente, se aplica la regla
// automática del modelo (`subgruposNecesarios`).
const materiasPorId = new Map(proyecto.materias.map((m) => [m.id, m]))
const llaveAsignacion = (grupo: string, materia: string, componente: Componente) => `${grupo}|${materia}|${componente}`
const asignacionesBase = new Map(
  proyecto.asignaciones.map((a) => [llaveAsignacion(a.grupo, a.materia, a.componente), a]),
)
const perfilDe = new Map(profesores.map((p, i) => [p.id, perfiles[i]]))

// Componentes cubiertos por completo con clases fijas que empiezan en la tarde (p. ej. la clase virtual
// del 931 de 21 a 23): se dan a un profesor vespertino y sus horas cuentan en la franja vespertina.
const fijasPorComponente = new Map<string, { horas: number; tarde: boolean }>()
for (const c of proyecto.horario.filter((c) => c.fija)) {
  const k = llaveAsignacion(c.grupo, c.materia, c.componente)
  const previo = fijasPorComponente.get(k) ?? { horas: 0, tarde: true }
  fijasPorComponente.set(k, { horas: previo.horas + c.duracion, tarde: previo.tarde && c.hora >= FRANJAS.vespertino[0] })
}

const asignaciones: Asignacion[] = []
/** Turno en que cuenta cada asignación, sus horas de carga y si tiene clases fijas. */
const turnoDe = new Map<Asignacion, { turno: Turno; horas: number; fija: boolean }>()
const requeridas: Record<Turno, number> = { matutino: 0, vespertino: 0, libre: 0 }

for (const grupo of proyecto.grupos) {
  for (const idMateria of grupo.materias) {
    const materia = materiasPorId.get(idMateria)
    if (!materia) throw new Error(`El grupo ${grupo.id} tiene la materia ${idMateria}, que no existe`)
    const curso = `${grupo.id}/${materia.id}`
    for (const { componente, campo } of COMPONENTES) {
      if (materia[campo] === 0) continue
      const llave = llaveAsignacion(grupo.id, materia.id, componente)
      const base = asignacionesBase.get(llave)
      const subgrupos = base ? (base.subgrupos ?? 1) : subgruposNecesarios(materia, componente, grupo.alumnos, proyecto.salones)
      if (subgrupos === null) throw new Error(`${curso} ${componente}: ni la mitad del grupo cabe en un salón que cumpla`)
      // Con subgrupos a horas distintas el profesor da el componente dos veces: se cuenta doble.
      const horas = materia[campo] * subgrupos
      const fijas = fijasPorComponente.get(llave)
      const fijaEnLaTarde = fijas !== undefined && fijas.tarde && fijas.horas >= horas
      const turno: Turno = fijaEnLaTarde ? 'vespertino' : grupo.turno
      requeridas[turno] += horas

      let mejor: { id: string; puntaje: number } | null = null
      for (const profesor of profesores) {
        if (fijaEnLaTarde && perfilDe.get(profesor.id) !== 'vespertino') continue
        const carga = cargas.get(profesor.id)!
        const yaImparteCurso = carga.cursos.has(curso)
        if (!yaImparteCurso && carga.cursos.size >= MAX_MATERIAS_POR_PROFESOR) continue
        if (carga.horas + horas > carga.limite) continue
        if (carga.porTurno[turno] + horas > carga.limitePorTurno[turno]) continue

        // Menor puntaje = mejor candidato. Se reparte la carga en proporción a la disponibilidad,
        // con algo de azar y afinidad: la clase y el taller suelen ir con el mismo profesor; el laboratorio, a veces.
        let puntaje = (10 * (carga.horas + horas)) / carga.limite + azar.siguiente() * 3
        if (yaImparteCurso) puntaje -= componente === 'HL' ? 1 : 8
        if (carga.materias.has(materia.id)) puntaje -= 4
        if (!mejor || puntaje < mejor.puntaje) mejor = { id: profesor.id, puntaje }
      }

      if (!mejor) throw new Error(`Ningún profesor puede tomar ${curso} ${componente} (${horas} h, turno ${turno})`)
      const carga = cargas.get(mejor.id)!
      carga.horas += horas
      carga.porTurno[turno] += horas
      carga.cursos.add(curso)
      carga.materias.add(materia.id)
      const asignacion: Asignacion = {
        grupo: grupo.id,
        materia: materia.id,
        componente,
        profesor: mejor.id,
        ...(subgrupos === 2 ? { subgrupos } : {}),
      }
      asignaciones.push(asignacion)
      turnoDe.set(asignacion, { turno, horas, fija: fijas !== undefined })
    }
  }
}

// Se conservan las clases fijas de la instancia (p. ej. la clase virtual del 931), con el profesor
// que quedó asignado a su componente.
function horarioFijo() {
  const profesorDe = new Map(asignaciones.map((a) => [llaveAsignacion(a.grupo, a.materia, a.componente), a.profesor]))
  return proyecto.horario
    .filter((c) => c.fija)
    .map((c) => ({ ...c, profesor: c.profesor ?? profesorDe.get(llaveAsignacion(c.grupo, c.materia, c.componente)) ?? null }))
}
const conAsignaciones = (): Proyecto => ({ ...proyecto, profesores, asignaciones, horario: horarioFijo() })

// ---------------------------------------------------------------------------
// Revisión por grupo (revisarDisponibilidadGrupos, la misma de la validación previa)
// ---------------------------------------------------------------------------
// Las horas por alumno de cada grupo deben caber, con margen, en la disponibilidad conjunta de sus
// profesores. Los topes de carga son por profesor y no lo garantizan: en la primera versión, los 6
// profesores del 952 eran vespertinos y daban 36 h en 34 casillas. Mientras un grupo tenga error o
// aviso, se reasigna lo necesario, eligiendo la opción que deje al grupo con más margen:
// 1. Mover una materia (o un componente suelto) del subconjunto de profesores más justo a otro profesor
//    con carga libre, primero de tiempo completo.
// 2. Si nadie tiene carga libre, intercambiar: un componente del grupo pasa a un profesor de otro grupo
//    y ese profesor le cede un componente suyo, sin que nadie pase de sus topes.
// Los componentes con clases fijas no se mueven. Ningún otro grupo tocado puede quedar con error o aviso.

const MAX_REASIGNACIONES = 40
const reasignaciones: string[] = []

/** Recalcula la carga del profesor desde las asignaciones (exacto también al deshacer). */
function recalcularCarga(id: string) {
  const carga = cargas.get(id)!
  carga.horas = 0
  carga.porTurno = { matutino: 0, vespertino: 0, libre: 0 }
  carga.cursos = new Set()
  for (const a of asignaciones) {
    if (a.profesor !== id) continue
    const { turno, horas } = turnoDe.get(a)!
    carga.horas += horas
    carga.porTurno[turno] += horas
    carga.cursos.add(`${a.grupo}/${a.materia}`)
    carga.materias.add(a.materia)
  }
}

const dentroDeTopes = (id: string) => {
  const c = cargas.get(id)!
  return (
    c.horas <= c.limite &&
    c.cursos.size <= MAX_MATERIAS_POR_PROFESOR &&
    (['matutino', 'vespertino', 'libre'] as const).every((t) => c.porTurno[t] <= c.limitePorTurno[t])
  )
}

interface CambioProfesor {
  a: Asignacion
  destino: string
}

/**
 * Prueba los cambios y los deshace. Devuelve el margen del grupo, o null si algún profesor pasa de sus
 * topes o algún otro grupo tocado queda con error o aviso.
 */
function probarCambios(grupo: string, cambios: CambioProfesor[]): number | null {
  const previos = cambios.map((c) => c.a.profesor!)
  const afectados = new Set([...previos, ...cambios.map((c) => c.destino)])
  cambios.forEach((c) => (c.a.profesor = c.destino))
  afectados.forEach(recalcularCarga)
  let margen: number | null = null
  if ([...afectados].every(dentroDeTopes)) {
    const revision = revisarDisponibilidadGrupos(conAsignaciones())
    const otros = new Set(cambios.map((c) => c.a.grupo).filter((g) => g !== grupo))
    if (revision.every((r) => !otros.has(r.grupo) || r.nivel === 'ok')) margen = revision.find((r) => r.grupo === grupo)!.margen
  }
  cambios.forEach((c, i) => (c.a.profesor = previos[i]))
  afectados.forEach(recalcularCarga)
  return margen
}

const describir = (c: CambioProfesor) =>
  `${c.a.grupo}/${c.a.materia} ${c.a.componente} (${turnoDe.get(c.a)!.horas} h): de ${c.a.profesor} (${perfilDe.get(c.a.profesor!)}) a ${c.destino} (${perfilDe.get(c.destino)})`

for (let intento = 0; ; intento++) {
  const pendiente = revisarDisponibilidadGrupos(conAsignaciones()).find((r) => r.nivel !== 'ok')
  if (!pendiente) break
  if (intento >= MAX_REASIGNACIONES) {
    throw new Error(`No se pudo dar margen al grupo ${pendiente.grupo}: ${pendiente.mensaje}\nReasignaciones:\n  ${reasignaciones.join('\n  ')}`)
  }
  const grupo = pendiente.grupo
  const movibles = asignaciones.filter((a) => !turnoDe.get(a)!.fija)
  const enSubconjunto = movibles.filter((a) => a.grupo === grupo && pendiente.profesores.includes(a.profesor!))

  // Candidatos para mover: la materia completa (lo que da el subconjunto) o un componente suelto.
  const paquetes: Asignacion[][] = []
  for (const idMateria of new Set(enSubconjunto.map((a) => a.materia))) {
    const componentes = enSubconjunto.filter((a) => a.materia === idMateria)
    paquetes.push(componentes)
    if (componentes.length > 1) for (const a of componentes) paquetes.push([a])
  }

  let mejor: { cambios: CambioProfesor[]; margen: number } | null = null
  const considerar = (cambios: CambioProfesor[]) => {
    const margen = probarCambios(grupo, cambios)
    // Solo cuenta si mejora el margen actual del grupo (si no, da vueltas entre opciones iguales).
    if (margen !== null && margen > pendiente.margen && (!mejor || margen > mejor.margen)) mejor = { cambios, margen }
  }

  // 1. Mover, primero a tiempo completo.
  for (const soloTiempoCompleto of [true, false]) {
    if (mejor) break
    for (const paquete of paquetes) {
      for (const destino of profesores) {
        if (pendiente.profesores.includes(destino.id)) continue
        if (soloTiempoCompleto && perfilDe.get(destino.id) !== 'tiempoCompleto') continue
        considerar(paquete.map((a) => ({ a, destino: destino.id })))
      }
    }
  }

  // 2. Intercambiar un componente del grupo con uno de otro grupo.
  if (!mejor) {
    for (const x of enSubconjunto) {
      for (const y of movibles) {
        if (y.grupo === grupo || pendiente.profesores.includes(y.profesor!) || y.profesor === x.profesor) continue
        considerar([
          { a: x, destino: y.profesor! },
          { a: y, destino: x.profesor! },
        ])
      }
    }
  }

  // 3. Cadena: x pasa a un profesor de tiempo completo T fuera del subconjunto, y T cede uno de sus
  //    componentes (de otro grupo) a cualquier profesor Q con espacio. Primero se descarta por topes,
  //    que es barato, y solo después se revisa la factibilidad.
  if (!mejor) {
    for (const x of enSubconjunto) {
      for (const t of profesores) {
        if (perfilDe.get(t.id) !== 'tiempoCompleto' || pendiente.profesores.includes(t.id)) continue
        for (const y of movibles) {
          if (y.profesor !== t.id || y.grupo === grupo) continue
          for (const q of profesores) {
            if (q.id === t.id || pendiente.profesores.includes(q.id)) continue
            const cambios = [
              { a: x, destino: t.id },
              { a: y, destino: q.id },
            ]
            const previos = cambios.map((c) => c.a.profesor!)
            const afectados = new Set([...previos, t.id, q.id])
            cambios.forEach((c) => (c.a.profesor = c.destino))
            afectados.forEach(recalcularCarga)
            const cabe = [...afectados].every(dentroDeTopes)
            cambios.forEach((c, i) => (c.a.profesor = previos[i]))
            afectados.forEach(recalcularCarga)
            if (cabe) considerar(cambios)
          }
        }
      }
    }
  }

  const elegido = mejor as { cambios: CambioProfesor[]; margen: number } | null
  if (!elegido) throw new Error(`No hay reasignación posible para el grupo ${grupo}: ${pendiente.mensaje}`)
  reasignaciones.push(elegido.cambios.map(describir).join('; y ') + ` → margen ${Math.round(elegido.margen * 100)}%`)
  const afectados = new Set(elegido.cambios.flatMap((c) => [c.a.profesor!, c.destino]))
  elegido.cambios.forEach((c) => (c.a.profesor = c.destino))
  afectados.forEach(recalcularCarga)
}

// Verificación: ningún profesor pasa del tope de carga.
for (const p of profesores) {
  const carga = cargas.get(p.id)!
  if (carga.horas > horasDisponibles(p) * FRACCION_CARGA) throw new Error(`${p.id} pasa del ${FRACCION_CARGA * 100}% de carga`)
}

// ---------------------------------------------------------------------------
// Salida
// ---------------------------------------------------------------------------

const resultado: Proyecto = conAsignaciones()

// Casillas en una sola línea (["lun", 7]) para que el archivo sea legible.
const json = JSON.stringify(resultado, null, 2).replace(/\[\s+("\w+"),\s+(\d+)\s+\]/g, '[$1, $2]')
writeFileSync(salida, json + '\n', 'utf8')

console.log(`Escrito ${path.relative(process.cwd(), salida)}`)
console.log(`${profesores.length} profesores, ${asignaciones.length} asignaciones\n`)

const suma = (f: (p: Profesor) => number) => profesores.reduce((s, p) => s + f(p), 0)
const fila = (turno: string, req: number, disp: number) => ({
  turno,
  'horas requeridas': req,
  'horas disponibles': disp,
  [`${FRACCION_CARGA * 100}% disponible`]: Math.floor(disp * FRACCION_CARGA),
  'requeridas / disponibles': `${Math.round((100 * req) / disp)}%`,
})
console.log('Horas requeridas contra disponibles (las disponibles por turno se traslapan en tiempo completo):')
console.table([
  fila(`matutino (${FRANJAS.matutino.join('-')})`, requeridas.matutino, suma((p) => horasDisponibles(p, FRANJAS.matutino))),
  fila(`vespertino (${FRANJAS.vespertino.join('-')})`, requeridas.vespertino, suma((p) => horasDisponibles(p, FRANJAS.vespertino))),
  ...(requeridas.libre > 0 ? [fila('libre', requeridas.libre, suma((p) => horasDisponibles(p)))] : []),
  fila('total', requeridas.matutino + requeridas.vespertino + requeridas.libre, suma((p) => horasDisponibles(p))),
])

console.log(
  `Revisión por grupo: horas de clase (subgrupos con profesor por separado) contra la disponibilidad conjunta de sus profesores (margen mínimo ${MARGEN_DISPONIBILIDAD * 100}%).`,
)
if (reasignaciones.length) {
  console.log('Reasignaciones para dar margen:')
  for (const r of reasignaciones) console.log(`  ${r}`)
}
console.table(
  revisarDisponibilidadGrupos(resultado).map((r) => ({
    grupo: r.grupo,
    nivel: r.nivel,
    'horas de clase': r.horasGrupo,
    'caso más justo': r.profesores.join(' '),
    horas: r.horas,
    casillas: r.casillas,
    margen: `${Math.round(r.margen * 100)}%`,
  })),
)

// Revisión por profesor (la de la validación previa): no debe fallar, porque los topes de carga
// (FRACCION_CARGA) ya cuentan los subgrupos por separado.
const porProfesor = revisarDisponibilidadProfesores(resultado)
const malos = porProfesor.filter((r) => r.nivel !== 'ok')
if (malos.length) throw new Error(`Profesores sin margen: ${malos.map((r) => r.mensaje).join(' ')}`)
console.log(
  `Revisión por profesor (subgrupos por separado): todos con margen; el más justo es ${
    [...porProfesor].sort((a, b) => a.margen - b.margen)[0]?.mensaje ?? '-'
  }`,
)

console.log('Carga por profesor:')
console.table(
  profesores.map((p, i) => {
    const carga = cargas.get(p.id)!
    const disponibles = horasDisponibles(p)
    return {
      profesor: p.id,
      perfil: perfiles[i],
      materias: carga.cursos.size,
      horas: carga.horas,
      disponibles,
      carga: `${Math.round((100 * carga.horas) / disponibles)}%`,
      maxHorasDia: p.maxHorasDia ?? '-',
      prefiereNo: p.prefiereNo.length,
    }
  }),
)
