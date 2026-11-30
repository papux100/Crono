// Índice precalculado del proyecto para evaluar la aptitud rápido.
//
// Se arma una vez por proyecto (o cada vez que cambian los datos, no el horario) y se reutiliza en
// miles de evaluaciones. Traduce los ids a números y guarda máscaras de bits por día: el bit h
// representa la casilla de h:00 a h+1:00, para las 24 horas del día.

import {
  DIAS,
  FRANJAS_TURNO,
  PESOS_POR_DEFECTO,
  particion,
  type Casilla,
  type Componente,
  type Pesos,
  type Proyecto,
} from '../modelo/index.ts'

export const HORAS_DIA = 24
export const N_DIAS = DIAS.length
/** Casillas por entidad: 6 días × 24 horas. */
export const CASILLAS = N_DIAS * HORAS_DIA
export const COMPONENTES: readonly Componente[] = ['HC', 'HL', 'HT']
export const COMP_HC = 0
export const COMP_HL = 1
export const COMP_HT = 2

/** Máscara con los bits de [desde, hasta) dentro de las 24 horas. */
export function rango(desde: number, hasta: number): number {
  const lo = Math.max(0, desde)
  const hi = Math.min(HORAS_DIA, hasta)
  if (hi <= lo) return 0
  return ((1 << (hi - lo)) - 1) << lo
}

export const TODO_EL_DIA = rango(0, HORAS_DIA)

/** Número de bits encendidos. */
export function bits(x: number): number {
  x = x - ((x >>> 1) & 0x55555555)
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

/** Primer bit encendido (hora más temprana). x no debe ser 0. */
export function primerBit(x: number): number {
  return 31 - Math.clz32(x & -x)
}

/** Último bit encendido (hora más tardía). x no debe ser 0. */
export function ultimoBit(x: number): number {
  return 31 - Math.clz32(x)
}

export function claveAsignacion(grupo: string, materia: string, componente: string): string {
  return `${grupo}|${materia}|${componente}`
}

export interface RestriccionIndice {
  id: string
  nombre: string
  obligatoria: boolean
  /** Máscara por día. */
  mascara: Int32Array
  /** 0 = todos; 1 = por grupo (semestres o grupos); 2 = por profesor; 3 = por salón. */
  modo: 0 | 1 | 2 | 3
  aplicaGrupo: Uint8Array
  aplicaProfesor: Uint8Array
  aplicaSalon: Uint8Array
}

export interface Indice {
  proyecto: Proyecto
  pesos: Pesos
  diaIdx: Map<string, number>
  grupoIdx: Map<string, number>
  materiaIdx: Map<string, number>
  profesorIdx: Map<string, number>
  salonIdx: Map<string, number>
  /** Clave `grupo|materia|componente` → índice en `proyecto.asignaciones`. */
  asignacionIdx: Map<string, number>
  /** Lo mismo con números: [(g * nMaterias + m) * 3 + componente] → asignación, o -1. */
  asigDe: Int32Array
  nGrupos: number
  nMaterias: number
  nProfesores: number
  nSalones: number
  nAsignaciones: number
  grupoAlumnos: Int32Array
  /** Horas fuera de la franja del turno (0 si el turno es 'libre'). */
  grupoFueraTurno: Int32Array
  /** Horas por componente: [m * 3 + componente]. */
  materiaHoras: Int32Array
  materiaComputo: Uint8Array
  materiaProyector: Uint8Array
  asigGrupo: Int32Array
  asigMateria: Int32Array
  asigComp: Int32Array
  asigProfesor: (string | null)[]
  asigSubgrupos: Int32Array
  /** Horas requeridas por subgrupo (o por el grupo completo). */
  asigHoras: Int32Array
  /** Bloques de la partición preferida. */
  asigBloquesPreferidos: Int32Array
  salonCapacidad: Int32Array
  salonComputadoras: Uint8Array
  salonProyector: Uint8Array
  salonVirtual: Uint8Array
  salonEdificio: Int32Array
  /** Ocupado por otros programas: [s * 6 + día]. */
  salonOcupado: Int32Array
  /** [p * 6 + día] */
  profOcupado: Int32Array
  profPrefiereNo: Int32Array
  /** 0 = sin límite. */
  profMaxHorasDia: Int32Array
  /** Horas permitidas por día (0 si el día no está activo). */
  horarioDia: Int32Array
  restricciones: RestriccionIndice[]
  /**
   * Horas bloqueadas para el grupo por restricciones obligatorias que le aplican (a todos, por
   * semestre o por grupo): [g * 6 + día]. No cuentan como hueco.
   */
  grupoBloqueado: Int32Array
}

function indexar(ids: readonly string[]): Map<string, number> {
  const mapa = new Map<string, number>()
  ids.forEach((id, i) => {
    if (!mapa.has(id)) mapa.set(id, i)
  })
  return mapa
}

function mascarasDeCasillas(destino: Int32Array, base: number, casillas: readonly Casilla[], diaIdx: Map<string, number>) {
  for (const [dia, hora] of casillas) {
    const d = diaIdx.get(dia)
    if (d === undefined) continue
    destino[base + d] |= rango(hora, hora + 1)
  }
}

export function prepararIndice(proyecto: Proyecto): Indice {
  const { configuracion, materias, grupos, asignaciones, profesores, salones, restricciones } = proyecto
  const diaIdx = indexar(DIAS)
  const grupoIdx = indexar(grupos.map((g) => g.id))
  const materiaIdx = indexar(materias.map((m) => m.id))
  const profesorIdx = indexar(profesores.map((p) => p.id))
  const salonIdx = indexar(salones.map((s) => s.id))
  const nG = grupos.length
  const nM = materias.length
  const nP = profesores.length
  const nS = salones.length
  const nA = asignaciones.length

  const grupoAlumnos = new Int32Array(nG)
  const grupoFueraTurno = new Int32Array(nG)
  grupos.forEach((g, i) => {
    grupoAlumnos[i] = g.alumnos
    grupoFueraTurno[i] = g.turno === 'libre' ? 0 : TODO_EL_DIA & ~rango(...FRANJAS_TURNO[g.turno])
  })

  const materiaHoras = new Int32Array(nM * 3)
  const materiaComputo = new Uint8Array(nM)
  const materiaProyector = new Uint8Array(nM)
  materias.forEach((m, i) => {
    materiaHoras[i * 3 + COMP_HC] = m.hc
    materiaHoras[i * 3 + COMP_HL] = m.hl
    materiaHoras[i * 3 + COMP_HT] = m.ht
    materiaComputo[i] = m.requiereComputo ? 1 : 0
    materiaProyector[i] = m.requiereProyector ? 1 : 0
  })

  const asignacionIdx = new Map<string, number>()
  const asigDe = new Int32Array(nG * nM * 3).fill(-1)
  const asigGrupo = new Int32Array(nA).fill(-1)
  const asigMateria = new Int32Array(nA).fill(-1)
  const asigComp = new Int32Array(nA)
  const asigProfesor: (string | null)[] = []
  const asigSubgrupos = new Int32Array(nA)
  const asigHoras = new Int32Array(nA)
  const asigBloquesPreferidos = new Int32Array(nA)
  asignaciones.forEach((a, i) => {
    const clave = claveAsignacion(a.grupo, a.materia, a.componente)
    if (!asignacionIdx.has(clave)) asignacionIdx.set(clave, i)
    const g = grupoIdx.get(a.grupo) ?? -1
    const m = materiaIdx.get(a.materia) ?? -1
    const c = COMPONENTES.indexOf(a.componente)
    if (g >= 0 && m >= 0 && c >= 0 && asigDe[(g * nM + m) * 3 + c] < 0) asigDe[(g * nM + m) * 3 + c] = i
    asigGrupo[i] = g
    asigMateria[i] = m
    asigComp[i] = c
    asigProfesor.push(a.profesor)
    asigSubgrupos[i] = a.subgrupos ?? 1
    const horas = m >= 0 && c >= 0 ? materiaHoras[m * 3 + c] : 0
    asigHoras[i] = horas
    asigBloquesPreferidos[i] = particion(horas).length
  })

  const edificios = indexar([...new Set(salones.map((s) => s.edificio))])
  const salonCapacidad = new Int32Array(nS)
  const salonComputadoras = new Uint8Array(nS)
  const salonProyector = new Uint8Array(nS)
  const salonVirtual = new Uint8Array(nS)
  const salonEdificio = new Int32Array(nS)
  const salonOcupado = new Int32Array(nS * N_DIAS)
  salones.forEach((s, i) => {
    salonCapacidad[i] = s.capacidad
    salonComputadoras[i] = s.computadoras ? 1 : 0
    salonProyector[i] = s.proyector ? 1 : 0
    salonVirtual[i] = s.virtual ? 1 : 0
    salonEdificio[i] = edificios.get(s.edificio) ?? -1
    mascarasDeCasillas(salonOcupado, i * N_DIAS, s.ocupado, diaIdx)
  })

  const profOcupado = new Int32Array(nP * N_DIAS)
  const profPrefiereNo = new Int32Array(nP * N_DIAS)
  const profMaxHorasDia = new Int32Array(nP)
  profesores.forEach((p, i) => {
    mascarasDeCasillas(profOcupado, i * N_DIAS, p.ocupado, diaIdx)
    mascarasDeCasillas(profPrefiereNo, i * N_DIAS, p.prefiereNo, diaIdx)
    profMaxHorasDia[i] = p.maxHorasDia ?? 0
  })

  const horarioDia = new Int32Array(N_DIAS)
  for (const dia of configuracion.dias) {
    const d = diaIdx.get(dia)
    if (d !== undefined) horarioDia[d] = rango(configuracion.horaInicio, configuracion.horaFin)
  }

  const restriccionesIndice: RestriccionIndice[] = restricciones.map((r) => {
    const mascara = new Int32Array(N_DIAS)
    for (const dia of r.dias) {
      const d = diaIdx.get(dia)
      if (d !== undefined) mascara[d] |= rango(r.desde, r.hasta)
    }
    const aplicaGrupo = new Uint8Array(nG)
    const aplicaProfesor = new Uint8Array(nP)
    const aplicaSalon = new Uint8Array(nS)
    let modo: RestriccionIndice['modo'] = 0
    const a = r.aplicaA
    if (a.tipo === 'semestres') {
      modo = 1
      grupos.forEach((g, i) => {
        if (a.ids.includes(g.semestre)) aplicaGrupo[i] = 1
      })
    } else if (a.tipo === 'grupos') {
      modo = 1
      for (const id of a.ids) {
        const i = grupoIdx.get(id)
        if (i !== undefined) aplicaGrupo[i] = 1
      }
    } else if (a.tipo === 'profesores') {
      modo = 2
      for (const id of a.ids) {
        const i = profesorIdx.get(id)
        if (i !== undefined) aplicaProfesor[i] = 1
      }
    } else if (a.tipo === 'salones') {
      modo = 3
      for (const id of a.ids) {
        const i = salonIdx.get(id)
        if (i !== undefined) aplicaSalon[i] = 1
      }
    }
    return {
      id: r.id,
      nombre: r.nombre,
      obligatoria: r.tipo === 'obligatoria',
      mascara,
      modo,
      aplicaGrupo,
      aplicaProfesor,
      aplicaSalon,
    }
  })

  const grupoBloqueado = new Int32Array(nG * N_DIAS)
  for (const r of restriccionesIndice) {
    if (!r.obligatoria || r.modo > 1) continue
    for (let g = 0; g < nG; g++) {
      if (r.modo === 1 && r.aplicaGrupo[g] === 0) continue
      for (let d = 0; d < N_DIAS; d++) grupoBloqueado[g * N_DIAS + d] |= r.mascara[d]
    }
  }

  return {
    proyecto,
    // Un JSON viejo puede no traer los pesos nuevos.
    pesos: { ...PESOS_POR_DEFECTO, ...configuracion.pesos },
    diaIdx,
    grupoIdx,
    materiaIdx,
    profesorIdx,
    salonIdx,
    asignacionIdx,
    asigDe,
    nGrupos: nG,
    nMaterias: nM,
    nProfesores: nP,
    nSalones: nS,
    nAsignaciones: nA,
    grupoAlumnos,
    grupoFueraTurno,
    materiaHoras,
    materiaComputo,
    materiaProyector,
    asigGrupo,
    asigMateria,
    asigComp,
    asigProfesor,
    asigSubgrupos,
    asigHoras,
    asigBloquesPreferidos,
    salonCapacidad,
    salonComputadoras,
    salonProyector,
    salonVirtual,
    salonEdificio,
    salonOcupado,
    profOcupado,
    profPrefiereNo,
    profMaxHorasDia,
    horarioDia,
    restricciones: restriccionesIndice,
    grupoBloqueado,
  }
}
