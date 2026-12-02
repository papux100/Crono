// Función de aptitud de CRONO: la única que se usa en el algoritmo y en la edición manual.
//
// Reglas y unidades (docs/contexto.md, sección 3):
// - Duras: cada una se cuenta en horas en violación.
// - Blandas: cantidad × peso de `configuracion.pesos`.
// Las clases con profesor null se saltan todas las reglas de profesor.
//
// Rendimiento: se recorre el horario una vez y se llenan tablas de ocupación (grupo, profesor y
// salón, 6 días × 24 horas) y máscaras de bits por día. Las tablas se reutilizan entre llamadas.
// La ruta rápida no crea objetos ni funciones por clase: el texto de cada violación se arma en las
// funciones `detalle*`, que solo se llaman con `detalle: true`. El recorrido es el mismo con y sin
// detalle, así que el desglose es idéntico.

import { nombreClase, nombreMateriaGrupo, type Clase, type Componente, type Dia, type Proyecto } from '../modelo/index.ts'
import {
  CASILLAS,
  COMP_HC,
  COMP_HL,
  HORAS_DIA,
  N_DIAS,
  bits,
  prepararIndice,
  primerBit,
  rango,
  ultimoBit,
  type Indice,
} from './indice.ts'
import { REGLAS, REGLAS_BLANDAS, REGLAS_DURAS, esDura, type Regla } from './reglas.ts'

export interface OpcionesEvaluacion {
  /** Arma la lista de violaciones con detalle legible (para la interfaz y el artículo). */
  detalle?: boolean
  /** Reglas que no suman a los totales. Siguen en el desglose, marcadas en `excluidas`. */
  excluir?: readonly Regla[]
}

export interface Violacion {
  regla: Regla
  tipo: 'dura' | 'blanda'
  /** Horas u ocurrencias, según la regla. */
  cantidad: number
  /** Duras: igual a la cantidad. Blandas: cantidad × peso. */
  penalizacion: number
  grupo?: string
  materia?: string
  componente?: Componente
  subgrupo?: 1 | 2
  profesor?: string
  salon?: string
  dia?: Dia
  hora?: number
  duracion?: number
  /** Ids de las clases involucradas. */
  clases: string[]
  mensaje: string
}

export interface ResultadoRegla {
  cantidad: number
  /** Duras: igual a la cantidad. Blandas: cantidad × peso. */
  penalizacion: number
}

export interface ResultadoAptitud {
  /** Total de violaciones duras (horas), sin las reglas excluidas. */
  duras: number
  /** Penalización blanda ponderada, sin las reglas excluidas. */
  blandas: number
  desglose: Record<Regla, ResultadoRegla>
  excluidas: Regla[]
  /** Solo con `detalle: true`; vacía si no. */
  violaciones: Violacion[]
}

/** Comparación jerárquica: primero las duras y, si empatan, las blandas. Negativo si a es mejor. */
export function compararAptitud(a: ResultadoAptitud, b: ResultadoAptitud): number {
  return a.duras - b.duras || a.blandas - b.blandas
}

/** Atajo para la interfaz y los scripts: arma el índice y evalúa `proyecto.horario`. */
export function evaluarProyecto(proyecto: Proyecto, opciones: OpcionesEvaluacion = {}): ResultadoAptitud {
  return evaluar(prepararIndice(proyecto), proyecto.horario, opciones)
}

// ---------------------------------------------------------------------------
// Memoria reutilizable
// ---------------------------------------------------------------------------

const R = Object.fromEntries(REGLAS.map((r, i) => [r, i])) as Record<Regla, number>
const INFINITO = 1 << 30

interface Memoria {
  cap: number
  // Por clase
  valida: Uint8Array
  virt: Uint8Array
  g: Int32Array
  m: Int32Array
  s: Int32Array
  d: Int32Array
  p: Int32Array
  a: Int32Array
  sub: Int32Array
  hora: Int32Array
  fin: Int32Array
  mask: Int32Array
  sigAsig: Int32Array
  sigGD: Int32Array
  gmTocados: Int32Array
  parTocados: Int32Array
  // Por entidad
  /** Bloques por grupo, parte (0 completo, 1 = A, 2 = B) y hora: [(g * 3 + parte) * CASILLAS + …]. */
  gOcc: Int16Array
  sOcc: Int16Array
  pOcc: Int16Array
  pDia: Int32Array
  /** Horas con clase (sin virtuales) por grupo, parte y día: [(g * 3 + parte) * 6 + día]. */
  gDia: Int32Array
  /** Exceso de misma materia y de bloque largo por grupo, día y perfil (A o B): [(g * 6 + día) * 2 + perfil - 1]. */
  perfilMateria: Int32Array
  perfilRacha: Int32Array
  gm: Int32Array
  gmVisto: Int32Array
  parVisto: Int32Array
  primero: Int32Array
  slotHoras: Int32Array
  slotBloques: Int32Array
  cabezaAsig: Int32Array
  cabezaGD: Int32Array
  /** Exceso por hora de la entidad y el día que se revisan (choques). */
  exceso: Int32Array
  /** Último id visto en cada posición del horario y su índice (evita buscar en los Map). */
  cache: CacheIds
  marca: number
}

interface CacheTabla {
  ids: (string | null)[]
  idx: Int32Array
}

interface CacheIds {
  grupo: CacheTabla
  materia: CacheTabla
  salon: CacheTabla
  dia: CacheTabla
  profesor: CacheTabla
}

function cacheTabla(cap: number): CacheTabla {
  return { ids: new Array<string | null>(cap).fill(null), idx: new Int32Array(cap) }
}

function cacheIds(cap: number): CacheIds {
  return { grupo: cacheTabla(cap), materia: cacheTabla(cap), salon: cacheTabla(cap), dia: cacheTabla(cap), profesor: cacheTabla(cap) }
}

/**
 * Índice de un id. Si en esa posición del horario se vio el mismo texto la vez anterior, no busca en
 * el Map: comparar el mismo objeto de texto es casi gratis, y el algoritmo evalúa una y otra vez las
 * mismas clases.
 */
function buscar(tabla: CacheTabla, mapa: Map<string, number>, i: number, id: string): number {
  if (tabla.ids[i] === id) return tabla.idx[i]
  const idx = mapa.get(id) ?? -1
  tabla.ids[i] = id
  tabla.idx[i] = idx
  return idx
}

const memorias = new WeakMap<Indice, Memoria>()

function memoria(ix: Indice, n: number): Memoria {
  let mem = memorias.get(ix)
  if (!mem) {
    const gm = ix.nGrupos * ix.nMaterias
    mem = {
      cap: 0,
      valida: new Uint8Array(0),
      virt: new Uint8Array(0),
      g: new Int32Array(0),
      m: new Int32Array(0),
      s: new Int32Array(0),
      d: new Int32Array(0),
      p: new Int32Array(0),
      a: new Int32Array(0),
      sub: new Int32Array(0),
      hora: new Int32Array(0),
      fin: new Int32Array(0),
      mask: new Int32Array(0),
      sigAsig: new Int32Array(0),
      sigGD: new Int32Array(0),
      gmTocados: new Int32Array(0),
      parTocados: new Int32Array(0),
      gOcc: new Int16Array(ix.nGrupos * 3 * CASILLAS),
      sOcc: new Int16Array(ix.nSalones * CASILLAS),
      pOcc: new Int16Array(ix.nProfesores * CASILLAS),
      pDia: new Int32Array(ix.nProfesores * N_DIAS),
      gDia: new Int32Array(ix.nGrupos * 3 * N_DIAS),
      perfilMateria: new Int32Array(ix.nGrupos * N_DIAS * 2),
      perfilRacha: new Int32Array(ix.nGrupos * N_DIAS * 2),
      gm: new Int32Array(gm * N_DIAS * 3),
      gmVisto: new Int32Array(gm * N_DIAS),
      parVisto: new Int32Array(gm),
      primero: new Int32Array(gm * 2 * 3),
      slotHoras: new Int32Array(ix.nAsignaciones * 3),
      slotBloques: new Int32Array(ix.nAsignaciones * 3),
      cabezaAsig: new Int32Array(ix.nAsignaciones),
      cabezaGD: new Int32Array(ix.nGrupos * N_DIAS),
      exceso: new Int32Array(HORAS_DIA),
      cache: cacheIds(0),
      marca: 0,
    }
    memorias.set(ix, mem)
  }
  if (mem.cap < n) {
    const cap = Math.max(n, mem.cap * 2, 64)
    mem.cap = cap
    mem.valida = new Uint8Array(cap)
    mem.virt = new Uint8Array(cap)
    mem.g = new Int32Array(cap)
    mem.m = new Int32Array(cap)
    mem.s = new Int32Array(cap)
    mem.d = new Int32Array(cap)
    mem.p = new Int32Array(cap)
    mem.a = new Int32Array(cap)
    mem.sub = new Int32Array(cap)
    mem.hora = new Int32Array(cap)
    mem.fin = new Int32Array(cap)
    mem.mask = new Int32Array(cap)
    mem.sigAsig = new Int32Array(cap)
    mem.sigGD = new Int32Array(cap)
    mem.gmTocados = new Int32Array(cap)
    mem.parTocados = new Int32Array(cap)
    mem.cache = cacheIds(cap)
  }
  return mem
}


// ---------------------------------------------------------------------------
// Evaluación
// ---------------------------------------------------------------------------

/** Estado de una evaluación. Las fases son funciones aparte para que V8 las optimice pronto. */
interface Ctx {
  ix: Indice
  horario: readonly Clase[]
  n: number
  mem: Memoria
  cuenta: Float64Array
  det: boolean
  viol: Violacion[]
  nGm: number
  nPares: number
}

/**
 * Evalúa un horario contra el proyecto del índice. Rápida sin detalle; con `detalle: true` también
 * arma la lista de violaciones. El recorrido es el mismo en los dos casos: el detalle solo agrega
 * la lista, así que el desglose no cambia.
 */
export function evaluar(ix: Indice, horario: readonly Clase[], opciones: OpcionesEvaluacion = {}): ResultadoAptitud {
  const n = horario.length
  const mem = memoria(ix, n)
  const ctx: Ctx = {
    ix,
    horario,
    n,
    mem,
    cuenta: new Float64Array(REGLAS.length),
    det: opciones.detalle === true,
    viol: [],
    nGm: 0,
    nPares: 0,
  }
  limpiar(mem)
  pasadaClases(ctx)
  ocupacionProfesor(ctx)
  choquesGrupo(ctx)
  choquesSalon(ctx)
  reglasProfesor(ctx)
  cobertura(ctx)
  porGrupoDia(ctx)
  porMateriaDia(ctx)
  laboratorios(ctx)
  cambios(ctx)
  return totales(ctx, opciones.excluir)
}

function limpiar(mem: Memoria) {
  mem.gOcc.fill(0)
  mem.sOcc.fill(0)
  mem.pOcc.fill(0)
  mem.pDia.fill(0)
  mem.gDia.fill(0)
  mem.perfilMateria.fill(0)
  mem.perfilRacha.fill(0)
  mem.gm.fill(0)
  mem.primero.fill(INFINITO)
  mem.slotHoras.fill(0)
  mem.slotBloques.fill(0)
  mem.cabezaAsig.fill(-1)
  mem.cabezaGD.fill(-1)
  mem.marca++
}

/** 1. Por clase: traducir ids, reglas de una sola clase y llenar las tablas. */
function pasadaClases(ctx: Ctx) {
  const { ix, horario, n, mem, cuenta, det } = ctx
  const nM = ix.nMaterias
  const marca = mem.marca
  const restricciones = ix.restricciones
  const cache = mem.cache
  for (let i = 0; i < n; i++) {
    const c = horario[i]
    const g = buscar(cache.grupo, ix.grupoIdx, i, c.grupo)
    const m = buscar(cache.materia, ix.materiaIdx, i, c.materia)
    const s = buscar(cache.salon, ix.salonIdx, i, c.salon)
    const d = buscar(cache.dia, ix.diaIdx, i, c.dia)
    const comp = c.componente === 'HC' ? 0 : c.componente === 'HL' ? 1 : c.componente === 'HT' ? 2 : -1
    const enteros = Number.isInteger(c.hora) && Number.isInteger(c.duracion) && c.duracion > 0
    if (g < 0 || m < 0 || s < 0 || d < 0 || comp < 0 || !enteros) {
      mem.valida[i] = 0
      const horas = enteros ? c.duracion : 1
      cuenta[R.claseSinAsignacion] += horas
      if (det) detalleReferencia(ctx, c, horas, g, m, s, d, comp)
      continue
    }
    mem.valida[i] = 1
    const sub = c.subgrupo === 1 ? 1 : c.subgrupo === 2 ? 2 : 0
    const p = c.profesor === null ? -1 : buscar(cache.profesor, ix.profesorIdx, i, c.profesor)
    const a = ix.asigDe[(g * nM + m) * 3 + comp]
    const hora = c.hora
    const dur = c.duracion
    const mask = rango(hora, hora + dur)
    const esVirtual = ix.salonVirtual[s] === 1
    mem.g[i] = g
    mem.m[i] = m
    mem.s[i] = s
    mem.d[i] = d
    mem.p[i] = p
    mem.a[i] = a
    mem.sub[i] = sub
    mem.hora[i] = hora
    mem.fin[i] = hora + dur
    mem.mask[i] = mask
    mem.virt[i] = esVirtual ? 1 : 0

    // Asignación: existe, el subgrupo corresponde y el profesor es el asignado.
    const sinAsignacion =
      a < 0 ||
      (ix.asigSubgrupos[a] === 1 && sub !== 0) ||
      (ix.asigSubgrupos[a] === 2 && sub === 0) ||
      c.profesor !== ix.asigProfesor[a] ||
      (c.profesor !== null && p < 0)
    if (sinAsignacion) {
      cuenta[R.claseSinAsignacion] += dur
      if (det) detalleAsignacion(ctx, c, a, sub)
    } else {
      const slot = a * 3 + sub
      mem.slotHoras[slot] += dur
      mem.slotBloques[slot]++
    }
    if (a >= 0) {
      mem.sigAsig[i] = mem.cabezaAsig[a]
      mem.cabezaAsig[a] = i
    }

    // Horario permitido (una clase fija en salón virtual queda exenta)
    if (!(esVirtual && c.fija)) {
      const fuera = dur - bits(mask & ix.horarioDia[d])
      if (fuera > 0) {
        cuenta[R.fueraDeHorario] += fuera
        if (det) deClase(ctx, 'fueraDeHorario', fuera, c, `${fuera} h fuera del horario permitido`)
      }
    }

    // Restricciones que aplican a la clase
    let obligatoria = 0
    let preferente = 0
    for (let k = 0; k < restricciones.length; k++) {
      const r = restricciones[k]
      const choque = r.mascara[d] & mask
      if (choque === 0) continue
      const aplica =
        r.modo === 0 ||
        (r.modo === 1 && r.aplicaGrupo[g] === 1) ||
        (r.modo === 2 && p >= 0 && r.aplicaProfesor[p] === 1) ||
        (r.modo === 3 && r.aplicaSalon[s] === 1)
      if (!aplica) continue
      if (r.obligatoria) obligatoria |= choque
      else preferente |= choque
    }
    if (obligatoria) {
      const h = bits(obligatoria)
      cuenta[R.restriccionObligatoria] += h
      if (det) deClase(ctx, 'restriccionObligatoria', h, c, `${h} h en ${nombresRestricciones(ctx, i, true)}`)
    }
    if (preferente) {
      const h = bits(preferente)
      cuenta[R.restriccionPreferente] += h
      if (det) deClase(ctx, 'restriccionPreferente', h, c, `${h} h en ${nombresRestricciones(ctx, i, false)}`)
    }

    // Salón y equipo
    const ocupado = bits(mask & ix.salonOcupado[s * N_DIAS + d])
    if (ocupado) {
      cuenta[R.salonOcupado] += ocupado
      if (det) deClase(ctx, 'salonOcupado', ocupado, c, `${ocupado} h ocupadas por otro programa`)
    }
    if (!esVirtual) {
      const alumnos = sub ? Math.ceil(ix.grupoAlumnos[g] / 2) : ix.grupoAlumnos[g]
      if (alumnos > ix.salonCapacidad[s]) {
        cuenta[R.capacidad] += dur
        if (det) deClase(ctx, 'capacidad', dur, c, `${alumnos} alumnos en un salón para ${ix.salonCapacidad[s]}`)
      }
    }
    if (comp === COMP_HL && ix.materiaComputo[m] === 1 && ix.salonComputadoras[s] === 0) {
      cuenta[R.computadoras] += dur
      if (det) deClase(ctx, 'computadoras', dur, c, 'laboratorio en salón sin computadoras')
    }
    if (ix.materiaProyector[m] === 1 && ix.salonProyector[s] === 0) {
      cuenta[R.proyector] += dur
      if (det) deClase(ctx, 'proyector', dur, c, 'salón sin proyector')
    }
    if (comp !== COMP_HL && ix.salonComputadoras[s] === 1) {
      cuenta[R.salaComputoSinLaboratorio] += dur
      if (det) deClase(ctx, 'salaComputoSinLaboratorio', dur, c, `${c.componente === 'HC' ? 'clase' : 'taller'} en sala de cómputo`)
    }

    // Tablas de ocupación
    const lo = hora < 0 ? 0 : hora
    const hi = hora + dur > HORAS_DIA ? HORAS_DIA : hora + dur
    const gOcc = mem.gOcc
    const baseG = ((g * 3 + sub) * N_DIAS + d) * HORAS_DIA
    for (let h = lo; h < hi; h++) gOcc[baseG + h]++
    if (!esVirtual) {
      const sOcc = mem.sOcc
      const baseS = (s * N_DIAS + d) * HORAS_DIA
      for (let h = lo; h < hi; h++) sOcc[baseS + h]++
      const gd = g * N_DIAS + d
      mem.gDia[(g * 3 + sub) * N_DIAS + d] |= mask
      mem.sigGD[i] = mem.cabezaGD[gd]
      mem.cabezaGD[gd] = i
    }
    if (p >= 0) mem.pDia[p * N_DIAS + d] |= mask

    // Máscaras por grupo, materia y día (misma materia, bloque largo)
    const gmd = (g * nM + m) * N_DIAS + d
    if (mem.gmVisto[gmd] !== marca) {
      mem.gmVisto[gmd] = marca
      mem.gmTocados[ctx.nGm++] = gmd
    }
    mem.gm[gmd * 3 + sub] |= mask

    // Primer HC y primer HL de la semana (laboratorio antes que la clase)
    if (comp === COMP_HC || comp === COMP_HL) {
      const par = g * nM + m
      if (mem.parVisto[par] !== marca) {
        mem.parVisto[par] = marca
        mem.parTocados[ctx.nPares++] = par
      }
      const k = (par * 2 + (comp === COMP_HC ? 0 : 1)) * 3 + sub
      const t = d * HORAS_DIA + hora
      if (t < mem.primero[k]) mem.primero[k] = t
    }
  }
}

/**
 * 2. Ocupación del profesor: cada bloque cuenta, también la A y la B del mismo componente. La
 * excepción de A y B a la misma hora es solo para el grupo (choqueGrupo); un profesor no puede dar
 * los dos subgrupos a la vez.
 */
function ocupacionProfesor(ctx: Ctx) {
  const { n, mem } = ctx
  const { valida, p: P, d: D, hora: HORA, fin: FIN, pOcc } = mem
  for (let i = 0; i < n; i++) {
    const p = P[i]
    if (valida[i] === 0 || p < 0) continue
    const base = (p * N_DIAS + D[i]) * HORAS_DIA
    const lo = HORA[i] < 0 ? 0 : HORA[i]
    const hi = FIN[i] > HORAS_DIA ? HORAS_DIA : FIN[i]
    for (let h = lo; h < hi; h++) pOcc[base + h]++
  }
}

/**
 * 3. Choques de grupo con subgrupos fijos (supuesto respaldado por horarios de otras carreras de FIAD,
 * pendiente de confirmar con ISyTE: el grupo se divide en dos mitades fijas; la A son los mismos
 * alumnos en todas las materias, y la B también). Un bloque del grupo completo choca con
 * cualquier otro bloque del grupo; uno de la A choca con la A y con el grupo completo, pero nunca con
 * la B (de la misma materia o de otra), y al revés.
 * Exceso por hora = bloques − el mayor conjunto que puede convivir (un bloque completo, o una A y una
 * B), es decir, el mínimo de bloques que habría que quitar para que no quede choque.
 */
function choquesGrupo(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const gOcc = mem.gOcc
  const exceso = mem.exceso
  for (let g = 0; g < ix.nGrupos; g++) {
    for (let d = 0; d < N_DIAS; d++) {
      const b0 = (g * 3 * N_DIAS + d) * HORAS_DIA
      const b1 = ((g * 3 + 1) * N_DIAS + d) * HORAS_DIA
      const b2 = ((g * 3 + 2) * N_DIAS + d) * HORAS_DIA
      let total = 0
      for (let h = 0; h < HORAS_DIA; h++) {
        const w = gOcc[b0 + h]
        const a = gOcc[b1 + h]
        const b = gOcc[b2 + h]
        const juntos = (a > 0 ? 1 : 0) + (b > 0 ? 1 : 0)
        const conviven = w > 0 && juntos === 0 ? 1 : juntos
        const x = w + a + b - conviven
        exceso[h] = x
        total += x
      }
      if (total) {
        cuenta[R.choqueGrupo] += total
        if (det) detalleRachas(ctx, 'choqueGrupo', d, ENTIDAD_GRUPO, g)
      }
    }
  }
}

/** 4. Choques de salón (el virtual no choca). */
function choquesSalon(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const sOcc = mem.sOcc
  const exceso = mem.exceso
  for (let s = 0; s < ix.nSalones; s++) {
    if (ix.salonVirtual[s] === 1) continue
    for (let d = 0; d < N_DIAS; d++) {
      const base = (s * N_DIAS + d) * HORAS_DIA
      let total = 0
      for (let h = 0; h < HORAS_DIA; h++) {
        const e = sOcc[base + h] - 1
        const x = e > 0 ? e : 0
        exceso[h] = x
        total += x
      }
      if (total) {
        cuenta[R.choqueSalon] += total
        if (det) detalleRachas(ctx, 'choqueSalon', d, ENTIDAD_SALON, s)
      }
    }
  }
}

/** 5. Profesor: choques, disponibilidad, "prefiere no" y máximo de horas por día. */
function reglasProfesor(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const { pOcc, pDia, exceso } = mem
  for (let p = 0; p < ix.nProfesores; p++) {
    const max = ix.profMaxHorasDia[p]
    for (let d = 0; d < N_DIAS; d++) {
      const dia = pDia[p * N_DIAS + d]
      if (dia === 0) continue
      const base = (p * N_DIAS + d) * HORAS_DIA
      let total = 0
      for (let h = 0; h < HORAS_DIA; h++) {
        const e = pOcc[base + h] - 1
        const x = e > 0 ? e : 0
        exceso[h] = x
        total += x
      }
      if (total) {
        cuenta[R.choqueProfesor] += total
        if (det) detalleRachas(ctx, 'choqueProfesor', d, ENTIDAD_PROFESOR, p)
      }
      const noDisponible = dia & ix.profOcupado[p * N_DIAS + d]
      if (noDisponible) {
        cuenta[R.disponibilidadProfesor] += bits(noDisponible)
        if (det) detalleProfesor(ctx, 'disponibilidadProfesor', p, d, noDisponible, 'no disponible', bits(noDisponible))
      }
      const prefiereNo = dia & ix.profPrefiereNo[p * N_DIAS + d]
      if (prefiereNo) {
        cuenta[R.prefiereNo] += bits(prefiereNo)
        if (det) detalleProfesor(ctx, 'prefiereNo', p, d, prefiereNo, 'marcado "prefiere no"', bits(prefiereNo))
      }
      if (max > 0) {
        const horas = bits(dia)
        if (horas > max) {
          cuenta[R.maxHorasDia] += horas - max
          if (det) detalleProfesor(ctx, 'maxHorasDia', p, d, dia, `${horas} h de clase, máximo ${max}`, horas - max)
        }
      }
    }
  }
}

/** 6. Cobertura y fragmentación, por asignación y subgrupo. */
function cobertura(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const { slotHoras, slotBloques } = mem
  for (let a = 0; a < ix.nAsignaciones; a++) {
    if (ix.asigGrupo[a] < 0 || ix.asigMateria[a] < 0 || ix.asigComp[a] < 0) continue
    const dos = ix.asigSubgrupos[a] === 2
    const desde = dos ? 1 : 0
    const hasta = dos ? 2 : 0
    const requeridas = ix.asigHoras[a]
    const preferidos = ix.asigBloquesPreferidos[a]
    for (let sub = desde; sub <= hasta; sub++) {
      const slot = a * 3 + sub
      const programadas = slotHoras[slot]
      const diferencia = requeridas > programadas ? requeridas - programadas : programadas - requeridas
      if (diferencia) {
        cuenta[R.horasSinCubrir] += diferencia
        if (det) {
          const texto = programadas < requeridas ? `faltan ${diferencia} h` : `sobran ${diferencia} h`
          detalleAsignacionSlot(ctx, 'horasSinCubrir', diferencia, a, sub, `${texto} (${programadas} de ${requeridas})`)
        }
      }
      const extra = slotBloques[slot] - preferidos
      if (extra > 0) {
        cuenta[R.fragmentacion] += extra
        if (det) {
          const texto = `${slotBloques[slot]} bloques; la partición preferida tiene ${preferidos}`
          detalleAsignacionSlot(ctx, 'fragmentacion', extra, a, sub, texto)
        }
      }
    }
  }
}

/** Horas vacías entre la primera y la última clase del día, sin las bloqueadas para el grupo. */
function vaciasDe(horas: number, bloqueado: number): number {
  return horas === 0 ? 0 : rango(primerBit(horas), ultimoBit(horas) + 1) & ~horas & ~bloqueado
}

/**
 * 7. Por grupo y día, sin bloques virtuales: huecos, fuera de turno y horario parejo, por perfil de
 * alumno. Perfil A = grupo completo + subgrupo A; perfil B = grupo completo + subgrupo B. Por grupo y
 * día se toma el peor de los dos perfiles: así una hora en que la A y la B están en clases distintas
 * no cuenta doble, y un hueco que solo tiene una mitad sí cuenta. Horario parejo es semanal: se toma el
 * perfil con más diferencia en la semana. Sin subgrupos, los dos perfiles son iguales.
 */
function porGrupoDia(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const gDia = mem.gDia
  const minE = [INFINITO, INFINITO]
  const maxE = [-1, -1]
  const minS = [INFINITO, INFINITO]
  const maxS = [-1, -1]
  for (let g = 0; g < ix.nGrupos; g++) {
    minE[0] = minE[1] = minS[0] = minS[1] = INFINITO
    maxE[0] = maxE[1] = maxS[0] = maxS[1] = -1
    let conSubgrupos = false
    const fueraTurno = ix.grupoFueraTurno[g]
    for (let d = 0; d < N_DIAS; d++) {
      const w = gDia[g * 3 * N_DIAS + d]
      const a = gDia[(g * 3 + 1) * N_DIAS + d]
      const b = gDia[(g * 3 + 2) * N_DIAS + d]
      if ((w | a | b) === 0) continue
      const distintos = a !== b
      if (distintos) conSubgrupos = true
      const perfilA = w | a
      const perfilB = w | b
      const bloqueado = ix.grupoBloqueado[g * N_DIAS + d]
      const vaciasA = vaciasDe(perfilA, bloqueado)
      const vaciasB = vaciasDe(perfilB, bloqueado)
      const huecosA = bits(vaciasA)
      const huecosB = bits(vaciasB)
      if (huecosA || huecosB) {
        const peorA = huecosA >= huecosB
        const huecos = peorA ? huecosA : huecosB
        cuenta[R.hueco] += huecos
        if (det) detalleGrupoDia(ctx, 'hueco', huecos, g, d, peorA ? vaciasA : vaciasB, distintos ? (peorA ? 1 : 2) : 0)
      }
      const fueraA = perfilA & fueraTurno
      const fueraB = perfilB & fueraTurno
      const horasA = bits(fueraA)
      const horasB = bits(fueraB)
      if (horasA || horasB) {
        const peorA = horasA >= horasB
        const horas = peorA ? horasA : horasB
        cuenta[R.fueraDeTurno] += horas
        if (det) detalleGrupoDia(ctx, 'fueraDeTurno', horas, g, d, peorA ? fueraA : fueraB, distintos ? (peorA ? 1 : 2) : 0)
      }
      // Entrada y salida de cada perfil; un perfil sin clases ese día no cuenta.
      for (let k = 0; k < 2; k++) {
        const perfil = k === 0 ? perfilA : perfilB
        if (perfil === 0) continue
        const primera = primerBit(perfil)
        const salida = ultimoBit(perfil) + 1
        if (primera < minE[k]) minE[k] = primera
        if (primera > maxE[k]) maxE[k] = primera
        if (salida < minS[k]) minS[k] = salida
        if (salida > maxS[k]) maxS[k] = salida
      }
    }
    const difA = maxE[0] >= 0 ? maxE[0] - minE[0] + (maxS[0] - minS[0]) : 0
    const difB = maxE[1] >= 0 ? maxE[1] - minE[1] + (maxS[1] - minS[1]) : 0
    if (difA || difB) {
      const k = difA >= difB ? 0 : 1
      const diferencia = k === 0 ? difA : difB
      cuenta[R.horarioParejo] += diferencia
      if (det) detalleParejo(ctx, g, diferencia, minE[k], maxE[k], minS[k], maxS[k], conSubgrupos ? k + 1 : 0)
    }
  }
}

/** Violación pendiente de un perfil: se emite solo si su perfil es el peor del grupo ese día. */
interface Pendiente {
  gd: number
  /** 0 = cuenta en los dos perfiles; 1 = A; 2 = B. */
  perfil: number
  emitir: () => void
}

/** Emite las pendientes del perfil elegido en cada grupo y día (y las que cuentan en los dos). */
function emitirPeores(pendientes: Pendiente[], porPerfil: Int32Array) {
  for (const p of pendientes) {
    const elegido = porPerfil[p.gd * 2] >= porPerfil[p.gd * 2 + 1] ? 1 : 2
    if (p.perfil === 0 || p.perfil === elegido) p.emitir()
  }
}

/**
 * 8. Por grupo, materia y día, por perfil de alumno: misma materia y bloque largo. Cada materia se mide
 * con el perfil A (grupo completo + A) y el B (grupo completo + B); por grupo y día se suman las
 * materias de cada perfil y se toma el peor de los dos. Sin subgrupos ese día, la materia cuenta igual
 * en los dos perfiles.
 */
function porMateriaDia(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const { gm, gmTocados, perfilMateria, perfilRacha } = mem
  const porGrupo = ix.nMaterias * N_DIAS
  const pendMateria: Pendiente[] = []
  const pendRacha: Pendiente[] = []
  for (let t = 0; t < ctx.nGm; t++) {
    const gmd = gmTocados[t]
    const gd = Math.floor(gmd / porGrupo) * N_DIAS + (gmd % N_DIAS)
    const w = gm[gmd * 3]
    const sa = gm[gmd * 3 + 1]
    const sb = gm[gmd * 3 + 2]
    const conSub = (sa | sb) !== 0
    const desde = conSub ? 1 : 0
    const hasta = conSub ? 2 : 0
    for (let perfil = desde; perfil <= hasta; perfil++) {
      const horas = perfil === 0 ? w : w | (perfil === 1 ? sa : sb)
      const total = bits(horas)
      let materia = 0
      let racha = 0
      if (total > 2) {
        materia = total - 2
        if (det) {
          const exceso = materia
          pendMateria.push({ gd, perfil, emitir: () => detalleMateriaDia(ctx, 'mismaMateriaMismoDia', exceso, gmd, perfil, horas, `${total} h de la materia (${exceso} de más)`) })
        }
      }
      // Rachas de horas seguidas
      let resto = horas
      while (resto) {
        const ini = primerBit(resto)
        let fin = ini
        while (fin < HORAS_DIA && (resto >> fin) & 1) fin++
        resto &= ~rango(ini, fin)
        const largo = fin - ini
        if (largo > 2) {
          racha += largo - 2
          if (det) pendRacha.push({ gd, perfil, emitir: () => detalleMateriaDia(ctx, 'bloqueLargo', largo - 2, gmd, perfil, rango(ini, fin), `${ini}–${fin}: ${largo} h seguidas`) })
        }
      }
      if (perfil !== 2) {
        perfilMateria[gd * 2] += materia
        perfilRacha[gd * 2] += racha
      }
      if (perfil !== 1) {
        perfilMateria[gd * 2 + 1] += materia
        perfilRacha[gd * 2 + 1] += racha
      }
    }
  }
  for (let gd = 0; gd < ix.nGrupos * N_DIAS; gd++) {
    const ma = perfilMateria[gd * 2]
    const mb = perfilMateria[gd * 2 + 1]
    cuenta[R.mismaMateriaMismoDia] += ma > mb ? ma : mb
    const ra = perfilRacha[gd * 2]
    const rb = perfilRacha[gd * 2 + 1]
    cuenta[R.bloqueLargo] += ra > rb ? ra : rb
  }
  if (det) {
    emitirPeores(pendMateria, perfilMateria)
    emitirPeores(pendRacha, perfilRacha)
  }
}

/** 9. Laboratorio antes que la clase, por grupo y materia con HC y HL, por perfil de alumno. */
function laboratorios(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const nM = ix.nMaterias
  const { primero, parTocados } = mem
  for (let t = 0; t < ctx.nPares; t++) {
    const par = parTocados[t]
    const m = par % nM
    if (ix.materiaHoras[m * 3 + COMP_HC] === 0 || ix.materiaHoras[m * 3 + COMP_HL] === 0) continue
    const kHC = par * 6
    const kHL = par * 6 + 3
    const conSub =
      primero[kHC + 1] < INFINITO || primero[kHC + 2] < INFINITO || primero[kHL + 1] < INFINITO || primero[kHL + 2] < INFINITO
    const desde = conSub ? 1 : 0
    const hasta = conSub ? 2 : 0
    for (let perfil = desde; perfil <= hasta; perfil++) {
      let clase = primero[kHC]
      let lab = primero[kHL]
      if (perfil && primero[kHC + perfil] < clase) clase = primero[kHC + perfil]
      if (perfil && primero[kHL + perfil] < lab) lab = primero[kHL + perfil]
      if (clase === INFINITO || lab === INFINITO || lab >= clase) continue
      cuenta[R.laboratorioAntesDeClase]++
      if (det) detalleLaboratorio(ctx, par, perfil, lab, clase)
    }
  }
}

/**
 * 10. Cambio de salón y de edificio entre bloques seguidos (sin virtuales), por perfil de alumno: un
 * par cuenta en el perfil A si los dos bloques son del grupo completo o de la A, y lo mismo para la B.
 * Por grupo y día se toma el peor de los dos perfiles; un par de bloques del grupo completo cuenta en
 * los dos. Un bloque de la A seguido de uno de la B no tiene alumnos en común y no cuenta.
 */
function cambios(ctx: Ctx) {
  const { ix, mem, cuenta, det } = ctx
  const { cabezaGD, sigGD, sub: SUB, s: S, hora: HORA, fin: FIN } = mem
  const edificio = ix.salonEdificio
  for (let gd = 0; gd < ix.nGrupos * N_DIAS; gd++) {
    const cabeza = cabezaGD[gd]
    if (cabeza < 0) continue
    let salonA = 0
    let salonB = 0
    let edificioA = 0
    let edificioB = 0
    for (let i = cabeza; i >= 0; i = sigGD[i]) {
      for (let j = cabeza; j >= 0; j = sigGD[j]) {
        if (FIN[i] !== HORA[j] || S[i] === S[j]) continue
        const si = SUB[i]
        const sj = SUB[j]
        const enA = si !== 2 && sj !== 2
        const enB = si !== 1 && sj !== 1
        if (!enA && !enB) continue
        const otroEdificio = edificio[S[i]] !== edificio[S[j]]
        if (enA) {
          salonA++
          if (otroEdificio) edificioA++
        }
        if (enB) {
          salonB++
          if (otroEdificio) edificioB++
        }
      }
    }
    cuenta[R.cambioSalon] += salonA > salonB ? salonA : salonB
    cuenta[R.cambioEdificio] += edificioA > edificioB ? edificioA : edificioB
    if (det && (salonA || salonB)) {
      // Se repite el recorrido solo con detalle, para emitir los pares del perfil elegido.
      const perfilSalon = salonA >= salonB ? 1 : 2
      const perfilEdificio = edificioA >= edificioB ? 1 : 2
      for (let i = cabeza; i >= 0; i = sigGD[i]) {
        for (let j = cabeza; j >= 0; j = sigGD[j]) {
          if (FIN[i] !== HORA[j] || S[i] === S[j]) continue
          const si = SUB[i]
          const sj = SUB[j]
          const en = (perfil: number) => (si === 0 || si === perfil) && (sj === 0 || sj === perfil)
          if (en(perfilSalon)) detalleCambio(ctx, i, j, 'cambioSalon')
          if (edificio[S[i]] !== edificio[S[j]] && en(perfilEdificio)) detalleCambio(ctx, i, j, 'cambioEdificio')
        }
      }
    }
  }
}

function totales(ctx: Ctx, excluir: readonly Regla[] = []): ResultadoAptitud {
  const { ix, cuenta, viol, det } = ctx
  const excluidas = [...new Set(excluir)]
  const fuera = new Set<Regla>(excluidas)
  const desglose = {} as Record<Regla, ResultadoRegla>
  let duras = 0
  let blandas = 0
  for (const regla of REGLAS_DURAS) {
    const cantidad = cuenta[R[regla]]
    desglose[regla] = { cantidad, penalizacion: cantidad }
    if (!fuera.has(regla)) duras += cantidad
  }
  for (const regla of REGLAS_BLANDAS) {
    const cantidad = cuenta[R[regla]]
    const penalizacion = cantidad * ix.pesos[regla]
    desglose[regla] = { cantidad, penalizacion }
    if (!fuera.has(regla)) blandas += penalizacion
  }
  if (det) viol.sort((x, y) => R[x.regla] - R[y.regla])
  return { duras, blandas, desglose, excluidas, violaciones: viol }
}

// ---------------------------------------------------------------------------
// Detalle (solo con `detalle: true`; fuera de la ruta rápida)
// ---------------------------------------------------------------------------

const DIA: readonly Dia[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab']
const ENTIDAD_GRUPO = 0
const ENTIDAD_SALON = 1
const ENTIDAD_PROFESOR = 2

type DatosViolacion = Omit<Violacion, 'regla' | 'tipo' | 'cantidad' | 'penalizacion'>

function registrar(ctx: Ctx, regla: Regla, cantidad: number, datos: DatosViolacion) {
  const dura = esDura(regla)
  const peso = dura ? 1 : ctx.ix.pesos[regla]
  ctx.viol.push({ regla, tipo: dura ? 'dura' : 'blanda', cantidad, penalizacion: cantidad * peso, ...datos })
}

function deClase(ctx: Ctx, regla: Regla, cantidad: number, c: Clase, texto: string) {
  registrar(ctx, regla, cantidad, {
    grupo: c.grupo,
    materia: c.materia,
    componente: c.componente,
    ...(c.subgrupo ? { subgrupo: c.subgrupo } : {}),
    ...(c.profesor ? { profesor: c.profesor } : {}),
    salon: c.salon,
    dia: c.dia,
    hora: c.hora,
    duracion: c.duracion,
    clases: [c.id],
    mensaje: `${etiquetaClase(ctx.ix, c)}: ${texto}`,
  })
}

function detalleReferencia(ctx: Ctx, c: Clase, horas: number, g: number, m: number, s: number, d: number, comp: number) {
  const faltan = [
    g < 0 && `grupo ${c.grupo}`,
    m < 0 && `materia ${c.materia}`,
    s < 0 && `salón ${c.salon}`,
    d < 0 && `día ${c.dia}`,
    comp < 0 && `componente ${c.componente}`,
  ].filter(Boolean)
  const texto = faltan.length ? `no existe ${faltan.join(', ')}` : 'hora o duración inválida'
  registrar(ctx, 'claseSinAsignacion', horas, { clases: [c.id], mensaje: `Clase ${c.id}: ${texto}` })
}

function detalleAsignacion(ctx: Ctx, c: Clase, a: number, sub: number) {
  const ix = ctx.ix
  let motivo: string
  if (a < 0) motivo = 'no hay asignación para este componente'
  else if (ix.asigSubgrupos[a] === 1 && sub !== 0) motivo = 'la asignación no va en subgrupos'
  else if (ix.asigSubgrupos[a] === 2 && sub === 0) motivo = 'la asignación va en subgrupos y la clase no dice cuál'
  else if (c.profesor !== ix.asigProfesor[a])
    motivo = `profesor ${c.profesor ?? 'sin asignar'}, pero la asignación dice ${ix.asigProfesor[a] ?? 'sin asignar'}`
  else motivo = `no existe el profesor ${c.profesor}`
  deClase(ctx, 'claseSinAsignacion', c.duracion, c, motivo)
}

function nombresRestricciones(ctx: Ctx, i: number, obligatoria: boolean): string {
  const { ix, mem } = ctx
  const g = mem.g[i]
  const p = mem.p[i]
  const s = mem.s[i]
  return ix.restricciones
    .filter(
      (r) =>
        r.obligatoria === obligatoria &&
        (r.mascara[mem.d[i]] & mem.mask[i]) !== 0 &&
        (r.modo === 0 ||
          (r.modo === 1 && r.aplicaGrupo[g] === 1) ||
          (r.modo === 2 && p >= 0 && r.aplicaProfesor[p] === 1) ||
          (r.modo === 3 && r.aplicaSalon[s] === 1)),
    )
    .map((r) => r.nombre)
    .join(', ')
}

/** Índices de las clases válidas de ese día que tocan esas horas y cumplen el filtro. */
function clasesQueCubren(ctx: Ctx, dia: number, horas: number, filtro: (i: number) => boolean): number[] {
  const { mem, n } = ctx
  const lista: number[] = []
  for (let i = 0; i < n; i++) {
    if (mem.valida[i] === 1 && mem.d[i] === dia && (mem.mask[i] & horas) !== 0 && filtro(i)) lista.push(i)
  }
  return lista
}

function ids(ctx: Ctx, lista: number[]): string[] {
  return lista.map((i) => ctx.horario[i].id)
}

/** Una violación por cada racha de horas con exceso (choques), según `mem.exceso`. */
function detalleRachas(ctx: Ctx, regla: Regla, d: number, entidad: number, e: number) {
  const { ix, mem, horario } = ctx
  const exceso = mem.exceso
  const filtro =
    entidad === ENTIDAD_GRUPO
      ? (i: number) => mem.g[i] === e
      : entidad === ENTIDAD_SALON
        ? (i: number) => mem.s[i] === e
        : (i: number) => mem.p[i] === e
  let h = 0
  while (h < HORAS_DIA) {
    if (exceso[h] === 0) {
      h++
      continue
    }
    const desde = h
    let total = 0
    while (h < HORAS_DIA && exceso[h] > 0) total += exceso[h++]
    const lista = clasesQueCubren(ctx, d, rango(desde, h), filtro)
    const nombres = lista.map((i) => etiquetaCorta(ix, horario[i])).join('; ')
    const cuando = `${DIA[d]} ${desde}–${h}`
    const base = { dia: DIA[d], hora: desde, duracion: h - desde, clases: ids(ctx, lista) }
    if (entidad === ENTIDAD_GRUPO) {
      const grupo = ix.proyecto.grupos[e].id
      registrar(ctx, regla, total, { ...base, grupo, mensaje: `${grupo} · ${cuando}: clases encimadas (${nombres})` })
    } else if (entidad === ENTIDAD_SALON) {
      const salon = ix.proyecto.salones[e].id
      registrar(ctx, regla, total, { ...base, salon, mensaje: `${salon} · ${cuando}: dos clases en el salón (${nombres})` })
    } else {
      const profesor = ix.proyecto.profesores[e].id
      registrar(ctx, regla, total, { ...base, profesor, mensaje: `${profesor} · ${cuando}: dos clases a la vez (${nombres})` })
    }
  }
}

function detalleProfesor(ctx: Ctx, regla: Regla, p: number, d: number, horas: number, texto: string, cantidad: number) {
  const profesor = ctx.ix.proyecto.profesores[p].id
  const clases = ids(ctx, clasesQueCubren(ctx, d, horas, (i) => ctx.mem.p[i] === p))
  const cuando = regla === 'maxHorasDia' ? DIA[d] : `${DIA[d]} ${horasTexto(horas)}`
  registrar(ctx, regla, cantidad, { profesor, dia: DIA[d], clases, mensaje: `${profesor} · ${cuando}: ${texto} (${clases.join(', ')})` })
}

function detalleAsignacionSlot(ctx: Ctx, regla: Regla, cantidad: number, a: number, sub: number, texto: string) {
  const { ix, mem, horario } = ctx
  const asig = ix.proyecto.asignaciones[a]
  const materia = ix.proyecto.materias[ix.asigMateria[a]]
  const clases: string[] = []
  for (let i = mem.cabezaAsig[a]; i >= 0; i = mem.sigAsig[i]) if (mem.sub[i] === sub) clases.unshift(horario[i].id)
  registrar(ctx, regla, cantidad, {
    grupo: asig.grupo,
    materia: asig.materia,
    componente: asig.componente,
    ...(sub ? { subgrupo: sub as 1 | 2 } : {}),
    clases,
    mensaje: `${nombreClase(asig.grupo, materia.nombre, asig.componente, sub)}: ${texto}`,
  })
}

/** "931" o, si el peor es un perfil de subgrupo, "931 · A". */
function grupoPerfil(ctx: Ctx, g: number, perfil: number): string {
  const grupo = ctx.ix.proyecto.grupos[g].id
  return perfil ? `${grupo} · ${'AB'[perfil - 1]}` : grupo
}

function detalleGrupoDia(ctx: Ctx, regla: Regla, cantidad: number, g: number, d: number, horas: number, perfil: number) {
  const { mem } = ctx
  const grupo = ctx.ix.proyecto.grupos[g].id
  const texto = regla === 'hueco' ? `${cantidad} h de hueco` : `${cantidad} h fuera de turno`
  const delPerfil = (i: number) => mem.g[i] === g && mem.virt[i] === 0 && (perfil === 0 || mem.sub[i] === 0 || mem.sub[i] === perfil)
  const clases = regla === 'hueco' ? [] : ids(ctx, clasesQueCubren(ctx, d, horas, delPerfil))
  registrar(ctx, regla, cantidad, {
    grupo,
    ...(perfil ? { subgrupo: perfil as 1 | 2 } : {}),
    dia: DIA[d],
    clases,
    mensaje: `${grupoPerfil(ctx, g, perfil)} · ${DIA[d]}: ${texto} (${horasTexto(horas)})`,
  })
}

function detalleParejo(ctx: Ctx, g: number, diferencia: number, minE: number, maxE: number, minS: number, maxS: number, perfil: number) {
  const grupo = ctx.ix.proyecto.grupos[g].id
  const entra = minE === maxE ? `entra a las ${minE}` : `entra entre las ${minE} y las ${maxE}`
  const sale = minS === maxS ? `sale a las ${minS}` : `sale entre las ${minS} y las ${maxS}`
  registrar(ctx, 'horarioParejo', diferencia, {
    grupo,
    ...(perfil ? { subgrupo: perfil as 1 | 2 } : {}),
    clases: [],
    mensaje: `${grupoPerfil(ctx, g, perfil)}: ${entra}, ${sale} (${diferencia} h de diferencia)`,
  })
}

function detalleMateriaDia(ctx: Ctx, regla: Regla, cantidad: number, gmd: number, perfil: number, horas: number, texto: string) {
  const { ix, mem } = ctx
  const nM = ix.nMaterias
  const d = gmd % N_DIAS
  const m = Math.floor(gmd / N_DIAS) % nM
  const g = Math.floor(gmd / (N_DIAS * nM))
  const grupo = ix.proyecto.grupos[g].id
  const materia = ix.proyecto.materias[m]
  const lista = clasesQueCubren(ctx, d, horas, (i) => mem.g[i] === g && mem.m[i] === m && (mem.sub[i] === 0 || mem.sub[i] === perfil))
  const racha = regla === 'bloqueLargo' ? { hora: primerBit(horas), duracion: bits(horas) } : {}
  registrar(ctx, regla, cantidad, {
    grupo,
    materia: materia.id,
    ...(perfil ? { subgrupo: perfil as 1 | 2 } : {}),
    dia: DIA[d],
    ...racha,
    clases: ids(ctx, lista),
    mensaje: `${nombreMateriaGrupo(grupo, materia.nombre, perfil)} · ${DIA[d]}${regla === 'bloqueLargo' ? ' ' : ': '}${texto}`,
  })
}

function detalleLaboratorio(ctx: Ctx, par: number, perfil: number, lab: number, clase: number) {
  const ix = ctx.ix
  const nM = ix.nMaterias
  const grupo = ix.proyecto.grupos[Math.floor(par / nM)].id
  const materia = ix.proyecto.materias[par % nM]
  registrar(ctx, 'laboratorioAntesDeClase', 1, {
    grupo,
    materia: materia.id,
    ...(perfil ? { subgrupo: perfil as 1 | 2 } : {}),
    clases: [],
    mensaje: `${nombreMateriaGrupo(grupo, materia.nombre, perfil)}: el primer laboratorio (${momento(lab)}) va antes que la primera clase (${momento(clase)})`,
  })
}

function detalleCambio(ctx: Ctx, i: number, j: number, regla: 'cambioSalon' | 'cambioEdificio') {
  const { ix, horario } = ctx
  const ci = horario[i]
  const cj = horario[j]
  const mensaje = `${ci.grupo} · ${ci.dia} ${cj.hora}: ${etiquetaCorta(ix, ci)} en ${ci.salon} → ${etiquetaCorta(ix, cj)} en ${cj.salon}`
  registrar(ctx, regla, 1, { grupo: ci.grupo, dia: ci.dia, hora: cj.hora, clases: [ci.id, cj.id], mensaje })
}

// ---------------------------------------------------------------------------
// Textos
// ---------------------------------------------------------------------------

function nombreMateria(ix: Indice, id: string): string {
  const m = ix.materiaIdx.get(id)
  return m === undefined ? id : ix.proyecto.materias[m].nombre
}

/** "931 · Lenguaje C L · A · lun 8–10 · E45-LR · P03" */
export function etiquetaClase(ix: Indice, c: Clase): string {
  const prof = c.profesor ? ` · ${c.profesor}` : ''
  return `${etiquetaCorta(ix, c)} · ${c.dia} ${c.hora}–${c.hora + c.duracion} · ${c.salon}${prof}`
}

/** "931 · Lenguaje C L · A" (ver `nombreClase`). */
function etiquetaCorta(ix: Indice, c: Clase): string {
  return nombreClase(c.grupo, nombreMateria(ix, c.materia), c.componente, c.subgrupo)
}

/** "8–10, 13–14" a partir de una máscara de horas. */
function horasTexto(mascara: number): string {
  const partes: string[] = []
  let h = 0
  while (h < HORAS_DIA) {
    if (!((mascara >> h) & 1)) {
      h++
      continue
    }
    const desde = h
    while (h < HORAS_DIA && (mascara >> h) & 1) h++
    partes.push(`${desde}–${h}`)
  }
  return partes.join(', ')
}

/** "mar 8" a partir de día × 24 + hora. */
function momento(t: number): string {
  return `${DIA[Math.floor(t / HORAS_DIA)]} ${t % HORAS_DIA}`
}
