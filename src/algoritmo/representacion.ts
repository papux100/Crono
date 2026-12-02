// Representación del algoritmo: genes (bloques), individuos (día, hora y salón de cada gen) y tablas
// de ocupación para estimar choques rápido al construir y en la búsqueda local.
//
// - Cada gen es un bloque de una asignación (grupo, materia, componente, subgrupo y profesor ya
//   decididos) con duración fija. Los bloques salen de la partición preferida (`particion`) de las
//   horas que faltan después de las clases fijas.
// - Las clases fijas también son genes, pero inmóviles: los operadores solo eligen entre `movibles`.
// - Dominio de cada gen móvil: días activos, horas de inicio donde el bloque cabe en el horario y
//   salones no virtuales que cumplen capacidad y equipo (`salonCumple`). Así el algoritmo nunca
//   viola fuera de horario, capacidad, computadoras ni proyector (decisión de diseño).
// - La aptitud de un individuo sale siempre de `evaluar()`. Las estimaciones de este archivo
//   (`costoDuro`, `costoBlando`) solo guían dónde colocar o qué mover.

import {
  ALGORITMO_POR_DEFECTO,
  DIAS,
  alumnosPorBloque,
  particion,
  salonCumple,
  type Clase,
  type ParametrosAlgoritmo,
  type Proyecto,
} from '../modelo/index.ts'
import { evaluar } from './aptitud.ts'
import { CASILLAS, COMPONENTES, COMP_HL, HORAS_DIA, N_DIAS, bits, prepararIndice, rango, type Indice } from './indice.ts'

export interface Gen {
  id: string
  fija: boolean
  /** Índice en `proyecto.asignaciones`, o -1 (solo en fijas sin asignación). */
  asignacion: number
  grupo: number
  materia: number
  comp: number
  /** 0 = grupo completo; 1 = A; 2 = B. */
  subgrupo: 0 | 1 | 2
  /** -1 = sin profesor. */
  profesor: number
  duracion: number
  /** Salones permitidos (índices). Vacío en las fijas. */
  salones: Int32Array
}

export interface Individuo {
  dia: Int8Array
  hora: Int8Array
  salon: Int16Array
  duras: number
  blandas: number
}

export interface Problema {
  proyecto: Proyecto
  ix: Indice
  parametros: ParametrosAlgoritmo
  genes: Gen[]
  /** Índices de los genes que el algoritmo puede mover. */
  movibles: Int32Array
  /** Genes de cada grupo (para la cruza). */
  genesPorGrupo: Int32Array[]
  /** Índices de los días activos. */
  dias: Int32Array
  horaInicio: number
  horaFin: number
  /** Horario reutilizable para evaluar: una clase por gen, en el mismo orden. */
  horario: Clase[]
  salonIds: string[]
  /** Ocupado + restricciones obligatorias de profesor: [p * 6 + día]. */
  profBloqueado: Int32Array
  /** Ocupado por otros programas + restricciones obligatorias de salón: [s * 6 + día]. */
  salonBloqueado: Int32Array
  /** Restricciones preferentes que aplican al grupo: [g * 6 + día]. */
  preferenteGrupo: Int32Array
  /** Restricciones preferentes de profesor: [p * 6 + día]. */
  preferenteProf: Int32Array
  /** Evaluaciones completas hechas con este problema. */
  evaluaciones: number
}

/** Parámetros efectivos: los del proyecto completados con los valores por defecto. */
export function parametrosDe(proyecto: Proyecto, cambios: Partial<ParametrosAlgoritmo> = {}): ParametrosAlgoritmo {
  return { ...ALGORITMO_POR_DEFECTO, ...proyecto.configuracion.algoritmo, ...cambios }
}

export function prepararProblema(proyecto: Proyecto, parametros: ParametrosAlgoritmo): Problema {
  const ix = prepararIndice(proyecto)
  const { configuracion, asignaciones, grupos, materias, salones } = proyecto
  const genes: Gen[] = []
  const horario: Clase[] = []

  // Clases fijas: genes inmóviles. Sus horas se descuentan de su asignación y subgrupo.
  const horasFijas = new Map<string, number>()
  if (parametros.respetarFijas) {
    for (const c of proyecto.horario) {
      if (!c.fija) continue
      const g = ix.grupoIdx.get(c.grupo) ?? -1
      const m = ix.materiaIdx.get(c.materia) ?? -1
      const comp = COMPONENTES.indexOf(c.componente)
      const a = g >= 0 && m >= 0 && comp >= 0 ? ix.asigDe[(g * ix.nMaterias + m) * 3 + comp] : -1
      const sub = c.subgrupo ?? 0
      const clave = `${a}|${sub}`
      horasFijas.set(clave, (horasFijas.get(clave) ?? 0) + c.duracion)
      genes.push({
        id: c.id,
        fija: true,
        asignacion: a,
        grupo: g,
        materia: m,
        comp,
        subgrupo: sub,
        profesor: c.profesor === null ? -1 : (ix.profesorIdx.get(c.profesor) ?? -1),
        duracion: c.duracion,
        salones: new Int32Array(0),
      })
      horario.push({ ...c })
    }
  }

  // Bloques de cada asignación y subgrupo, con la partición preferida de las horas que faltan.
  asignaciones.forEach((asig, a) => {
    const g = ix.asigGrupo[a]
    const m = ix.asigMateria[a]
    const comp = ix.asigComp[a]
    if (g < 0 || m < 0 || comp < 0) return
    const subgrupos = ix.asigSubgrupos[a] === 2 ? 2 : 1
    const alumnos = alumnosPorBloque(grupos[g].alumnos, subgrupos)
    const fisicos = salones.flatMap((s, i) => (s.virtual ? [] : [i]))
    let dominio = fisicos.filter((i) => salonCumple(salones[i], materias[m], asig.componente, alumnos))
    // Sin salón que cumpla, se deja elegir cualquiera y la aptitud marca la violación.
    if (dominio.length === 0) dominio = fisicos
    const salonesGen = Int32Array.from(dominio)
    for (let s = 1; s <= subgrupos; s++) {
      const sub = (subgrupos === 2 ? s : 0) as 0 | 1 | 2
      const faltan = ix.asigHoras[a] - (horasFijas.get(`${a}|${sub}`) ?? 0)
      if (faltan <= 0) continue
      particion(faltan).forEach((duracion, k) => {
        const id = `${asig.grupo}-${asig.materia}-${asig.componente}${sub ? '-' + 'AB'[sub - 1] : ''}-${k + 1}`
        genes.push({
          id,
          fija: false,
          asignacion: a,
          grupo: g,
          materia: m,
          comp,
          subgrupo: sub,
          profesor: asig.profesor === null ? -1 : (ix.profesorIdx.get(asig.profesor) ?? -1),
          duracion,
          salones: salonesGen,
        })
        horario.push({
          id,
          grupo: asig.grupo,
          materia: asig.materia,
          componente: asig.componente,
          ...(sub ? { subgrupo: sub as 1 | 2 } : {}),
          profesor: asig.profesor,
          salon: salones[dominio[0]].id,
          dia: DIAS[0],
          hora: configuracion.horaInicio,
          duracion,
          fija: false,
        })
      })
    }
  })

  const genesPorGrupo: number[][] = grupos.map(() => [])
  const movibles: number[] = []
  genes.forEach((gen, i) => {
    if (gen.fija) return
    movibles.push(i)
    genesPorGrupo[gen.grupo].push(i)
  })

  // Máscaras de bloqueo y preferentes por profesor, salón y grupo.
  const profBloqueado = Int32Array.from(ix.profOcupado)
  const salonBloqueado = Int32Array.from(ix.salonOcupado)
  const preferenteGrupo = new Int32Array(ix.nGrupos * N_DIAS)
  const preferenteProf = new Int32Array(ix.nProfesores * N_DIAS)
  for (const r of ix.restricciones) {
    for (let d = 0; d < N_DIAS; d++) {
      const mascara = r.mascara[d]
      if (!mascara) continue
      if (r.modo === 2) {
        const destino = r.obligatoria ? profBloqueado : preferenteProf
        for (let p = 0; p < ix.nProfesores; p++) if (r.aplicaProfesor[p]) destino[p * N_DIAS + d] |= mascara
      } else if (r.modo === 3) {
        if (r.obligatoria) for (let s = 0; s < ix.nSalones; s++) if (r.aplicaSalon[s]) salonBloqueado[s * N_DIAS + d] |= mascara
      } else if (!r.obligatoria) {
        for (let g = 0; g < ix.nGrupos; g++) if (r.modo === 0 || r.aplicaGrupo[g]) preferenteGrupo[g * N_DIAS + d] |= mascara
      }
    }
  }

  const dias = configuracion.dias.map((d) => DIAS.indexOf(d)).filter((d) => d >= 0)
  return {
    proyecto,
    ix,
    parametros,
    genes,
    movibles: Int32Array.from(movibles),
    genesPorGrupo: genesPorGrupo.map((l) => Int32Array.from(l)),
    dias: Int32Array.from(dias),
    horaInicio: configuracion.horaInicio,
    horaFin: configuracion.horaFin,
    horario,
    salonIds: salones.map((s) => s.id),
    profBloqueado,
    salonBloqueado,
    preferenteGrupo,
    preferenteProf,
    evaluaciones: 0,
  }
}

// ---------------------------------------------------------------------------
// Individuos
// ---------------------------------------------------------------------------

/** Individuo nuevo con las fijas en su lugar y los genes móviles sin colocar (día 0, primera hora). */
export function individuoVacio(pr: Problema): Individuo {
  const n = pr.genes.length
  const ind: Individuo = { dia: new Int8Array(n), hora: new Int8Array(n), salon: new Int16Array(n), duras: Infinity, blandas: Infinity }
  pr.genes.forEach((gen, i) => {
    if (gen.fija) {
      const c = pr.horario[i]
      ind.dia[i] = DIAS.indexOf(c.dia)
      ind.hora[i] = c.hora
      ind.salon[i] = pr.ix.salonIdx.get(c.salon) ?? 0
    } else {
      ind.dia[i] = pr.dias[0]
      ind.hora[i] = pr.horaInicio
      ind.salon[i] = gen.salones[0]
    }
  })
  return ind
}

export function clonar(ind: Individuo): Individuo {
  return { dia: ind.dia.slice(), hora: ind.hora.slice(), salon: ind.salon.slice(), duras: ind.duras, blandas: ind.blandas }
}

export function copiarEn(destino: Individuo, origen: Individuo) {
  destino.dia.set(origen.dia)
  destino.hora.set(origen.hora)
  destino.salon.set(origen.salon)
  destino.duras = origen.duras
  destino.blandas = origen.blandas
}

/** Negativo si a es mejor (jerárquica: duras y luego blandas). */
export function comparar(a: Individuo, b: Individuo): number {
  return a.duras - b.duras || a.blandas - b.blandas
}

/** Escribe el individuo en el horario reutilizable del problema. */
function escribir(pr: Problema, ind: Individuo) {
  const { genes, horario, salonIds } = pr
  for (let i = 0; i < genes.length; i++) {
    if (genes[i].fija) continue
    const c = horario[i]
    c.dia = DIAS[ind.dia[i]]
    c.hora = ind.hora[i]
    c.salon = salonIds[ind.salon[i]]
  }
}

/** Evalúa con la función de aptitud y guarda duras y blandas en el individuo. */
export function evaluarIndividuo(pr: Problema, ind: Individuo) {
  escribir(pr, ind)
  pr.evaluaciones++
  const r = evaluar(pr.ix, pr.horario)
  ind.duras = r.duras
  ind.blandas = r.blandas
}

/** Horario del individuo como clases nuevas (fijas incluidas), para guardarlo o mostrarlo. */
export function aClases(pr: Problema, ind: Individuo): Clase[] {
  escribir(pr, ind)
  return pr.horario.map((c) => ({ ...c }))
}

/** La hora de inicio cabe en el horario con esa duración. */
export function horaValida(pr: Problema, hora: number, duracion: number): boolean {
  return hora >= pr.horaInicio && hora + duracion <= pr.horaFin
}

// ---------------------------------------------------------------------------
// Ocupación (estimación rápida de choques)
// ---------------------------------------------------------------------------

/** Conteos por hora: [entidad * CASILLAS + día * 24 + hora]. */
export interface Ocupacion {
  /** Grupo por parte: [(g * 3 + subgrupo) * CASILLAS + …]. */
  grupo: Int16Array
  prof: Int16Array
  salon: Int16Array
  /** Horas de la materia por grupo, parte (0 completo, 1 = A, 2 = B) y día: [((g * nMaterias + m) * 3 + parte) * 6 + día]. */
  materiaDia: Int16Array
}

export function crearOcupacion(pr: Problema): Ocupacion {
  const { ix } = pr
  return {
    grupo: new Int16Array(ix.nGrupos * 3 * CASILLAS),
    prof: new Int16Array(ix.nProfesores * CASILLAS),
    salon: new Int16Array(ix.nSalones * CASILLAS),
    materiaDia: new Int16Array(ix.nGrupos * ix.nMaterias * 3 * N_DIAS),
  }
}

/** Suma (signo 1) o resta (signo -1) el gen i en la posición dada. */
export function marcar(pr: Problema, oc: Ocupacion, i: number, d: number, h: number, s: number, signo: 1 | -1) {
  const gen = pr.genes[i]
  const { ix } = pr
  if (gen.grupo < 0 || d < 0) return
  const fin = Math.min(h + gen.duracion, HORAS_DIA)
  const virtual = ix.salonVirtual[s] === 1
  for (let t = h; t < fin; t++) {
    const casilla = d * HORAS_DIA + t
    oc.grupo[(gen.grupo * 3 + gen.subgrupo) * CASILLAS + casilla] += signo
    if (gen.profesor >= 0) oc.prof[gen.profesor * CASILLAS + casilla] += signo
    if (!virtual) oc.salon[s * CASILLAS + casilla] += signo
  }
  if (gen.materia >= 0) oc.materiaDia[((gen.grupo * ix.nMaterias + gen.materia) * 3 + gen.subgrupo) * N_DIAS + d] += signo * gen.duracion
}

/** Llena la ocupación con todos los genes del individuo. */
export function llenarOcupacion(pr: Problema, oc: Ocupacion, ind: Individuo) {
  oc.grupo.fill(0)
  oc.prof.fill(0)
  oc.salon.fill(0)
  oc.materiaDia.fill(0)
  for (let i = 0; i < pr.genes.length; i++) marcar(pr, oc, i, ind.dia[i], ind.hora[i], ind.salon[i], 1)
}

/** Mueve el gen i en el individuo y en la ocupación. */
export function moverGen(pr: Problema, oc: Ocupacion | null, ind: Individuo, i: number, d: number, h: number, s: number) {
  if (oc) marcar(pr, oc, i, ind.dia[i], ind.hora[i], ind.salon[i], -1)
  ind.dia[i] = d
  ind.hora[i] = h
  ind.salon[i] = s
  if (oc) marcar(pr, oc, i, d, h, s, 1)
}

/**
 * Horas de choque estimadas si el gen i se pone en (d, h, s), con el gen fuera de la ocupación:
 * grupo, profesor y salón ocupados, bloqueos (restricciones obligatorias, `ocupado`) y exceso de
 * `maxHorasDia`. Choque de grupo con la misma regla de la aptitud (subgrupos fijos): un bloque del
 * grupo completo choca con todos los del grupo; uno de la A, con los del grupo completo y los de la A
 * (nunca con la B), y al revés. El profesor y el salón chocan con cualquier otro bloque, también con
 * el subgrupo hermano del mismo componente.
 */
export function costoDuro(pr: Problema, oc: Ocupacion, i: number, d: number, h: number, s: number): number {
  const gen = pr.genes[i]
  const { ix } = pr
  const g = gen.grupo
  const p = gen.profesor
  const dur = gen.duracion
  const mask = rango(h, h + dur)
  let bloqueo = ix.grupoBloqueado[g * N_DIAS + d] | pr.salonBloqueado[s * N_DIAS + d]
  if (p >= 0) bloqueo |= pr.profBloqueado[p * N_DIAS + d]
  let costo = bits(mask & bloqueo)
  const virtual = ix.salonVirtual[s] === 1
  const baseG = g * 3 * CASILLAS
  const sub = gen.subgrupo
  for (let t = h; t < h + dur; t++) {
    const casilla = d * HORAS_DIA + t
    const w = oc.grupo[baseG + casilla]
    const a = oc.grupo[baseG + CASILLAS + casilla]
    const b = oc.grupo[baseG + 2 * CASILLAS + casilla]
    costo += sub === 0 ? w + a + b : sub === 1 ? w + a : w + b
    // El profesor choca con cualquier otro bloque suyo, también con el subgrupo hermano.
    if (p >= 0) costo += oc.prof[p * CASILLAS + casilla]
    if (!virtual) costo += oc.salon[s * CASILLAS + casilla]
  }
  if (p >= 0) {
    const max = ix.profMaxHorasDia[p]
    if (max > 0) {
      let horas = 0
      const base = p * CASILLAS + d * HORAS_DIA
      for (let t = 0; t < HORAS_DIA; t++) if (oc.prof[base + t] > 0 || (t >= h && t < h + dur)) horas++
      if (horas > max) costo += horas - max
    }
  }
  return costo
}

/**
 * Penalización blanda estimada del gen en (d, h, s): fuera de turno, "prefiere no", restricción
 * preferente, HC o HT en sala de cómputo y horas de la misma materia ese día que ya tienen sus alumnos
 * (grupo completo más su subgrupo; para un bloque del grupo completo, el subgrupo con más horas).
 */
export function costoBlando(pr: Problema, oc: Ocupacion, i: number, d: number, h: number, s: number): number {
  const gen = pr.genes[i]
  const { ix } = pr
  const pesos = ix.pesos
  const mask = rango(h, h + gen.duracion)
  let costo = pesos.fueraDeTurno * bits(mask & ix.grupoFueraTurno[gen.grupo])
  let preferente = pr.preferenteGrupo[gen.grupo * N_DIAS + d]
  if (gen.profesor >= 0) {
    costo += pesos.prefiereNo * bits(mask & ix.profPrefiereNo[gen.profesor * N_DIAS + d])
    preferente |= pr.preferenteProf[gen.profesor * N_DIAS + d]
  }
  costo += pesos.restriccionPreferente * bits(mask & preferente)
  if (gen.comp !== COMP_HL && ix.salonComputadoras[s]) costo += pesos.salaComputoSinLaboratorio * gen.duracion
  if (gen.materia >= 0) {
    const base = (gen.grupo * ix.nMaterias + gen.materia) * 3 * N_DIAS + d
    const completo = oc.materiaDia[base]
    const a = oc.materiaDia[base + N_DIAS]
    const b = oc.materiaDia[base + 2 * N_DIAS]
    const propias = gen.subgrupo === 1 ? a : gen.subgrupo === 2 ? b : a > b ? a : b
    costo += pesos.mismaMateriaMismoDia * (completo + propias)
  }
  return costo
}

/** Costo duro estimado del gen en su lugar actual (lo saca y lo vuelve a poner). */
export function costoDuroActual(pr: Problema, oc: Ocupacion, ind: Individuo, i: number): number {
  const d = ind.dia[i]
  const h = ind.hora[i]
  const s = ind.salon[i]
  marcar(pr, oc, i, d, h, s, -1)
  const costo = costoDuro(pr, oc, i, d, h, s)
  marcar(pr, oc, i, d, h, s, 1)
  return costo
}
