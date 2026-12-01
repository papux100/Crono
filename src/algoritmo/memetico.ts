// Algoritmo memético (o AG puro con tipo 'genetico'). Ver docs/contexto.md, sección 5.
//
// Esquema generacional con elitismo: los ELITE mejores pasan sin cambios y el resto de la población
// se llena con hijos (torneo de 2, cruza por grupo con probabilidad `cruza`, mutación con
// probabilidad `mutacion`). Con tipo 'memetico', la búsqueda local (LS1 y LS2) se aplica a cada
// individuo inicial y a la fracción `busquedaLocal` de los hijos.
//
// La corrida avanza por pasos (`crearCorrida().paso()`, una generación por paso) para que el Worker
// pueda ceder el turno entre generaciones y atender la cancelación. `ejecutar` es el ciclo síncrono
// para Node y las pruebas.

import type { Clase, ParametrosAlgoritmo, Proyecto } from '../modelo/index.ts'
import { evaluar, type ResultadoAptitud } from './aptitud.ts'
import { crearAzar, semillaAleatoria } from './azar.ts'
import { busquedaLocal } from './busqueda-local.ts'
import { construir } from './construccion.ts'
import { crearCambio, cruzar, mutar, torneo } from './operadores.ts'
import {
  aClases,
  clonar,
  comparar,
  evaluarIndividuo,
  parametrosDe,
  prepararProblema,
  type Individuo,
  type Problema,
} from './representacion.ts'

export const ELITE = 2

export interface AptitudResumida {
  duras: number
  blandas: number
}

/** Estado al terminar una generación (la 0 es la población inicial). */
export interface Progreso {
  generacion: number
  mejor: AptitudResumida
  promedio: AptitudResumida
  /** Evaluaciones completas acumuladas. */
  evaluaciones: number
  /** Milisegundos desde el inicio. */
  ms: number
}

export type MotivoParo = 'generaciones' | 'sinMejora' | 'tiempo' | 'evaluaciones' | 'cancelado'

export interface ResultadoCorrida {
  /** Horario del mejor individuo, con las clases fijas. */
  horario: Clase[]
  /** Aptitud del mejor con detalle. */
  aptitud: ResultadoAptitud
  historial: Progreso[]
  parametros: ParametrosAlgoritmo
  semilla: number
  generaciones: number
  evaluaciones: number
  ms: number
  motivo: MotivoParo
}

export interface OpcionesCorrida {
  /** Cambia parámetros de `configuracion.algoritmo` solo para esta corrida. */
  parametros?: Partial<ParametrosAlgoritmo>
  /** Reloj en milisegundos (por defecto `performance.now`). */
  reloj?: () => number
  /**
   * Límite de tiempo en milisegundos. Se revisa al terminar cada generación, así que la corrida puede
   * pasarse por lo que tarda una generación.
   */
  limiteMs?: number
  /**
   * Límite de evaluaciones completas. También se revisa al terminar cada generación: en el memético,
   * una generación son unas 18 000 evaluaciones con población 80.
   */
  limiteEvaluaciones?: number
}

export interface Corrida {
  readonly problema: Problema
  readonly semilla: number
  readonly terminada: boolean
  /** Corre una generación (la primera llamada crea la población inicial). Null si ya terminó. */
  paso(): Progreso | null
  /** Pide detener la corrida; el resultado conserva el mejor encontrado. */
  cancelar(): void
  resultado(): ResultadoCorrida
}

export function crearCorrida(proyecto: Proyecto, opciones: OpcionesCorrida = {}): Corrida {
  const parametros = parametrosDe(proyecto, opciones.parametros)
  const semilla = parametros.semilla ?? semillaAleatoria()
  const azar = crearAzar(semilla)
  const reloj = opciones.reloj ?? (() => performance.now())
  const inicio = reloj()
  const pr = prepararProblema(proyecto, parametros)
  const memetico = parametros.tipo === 'memetico'
  const tamano = Math.max(2, Math.round(parametros.poblacion))
  const cambio = crearCambio()

  let poblacion: Individuo[] = []
  let mejor: Individuo | null = null
  let generacion = -1
  let sinMejora = 0
  let motivo: MotivoParo | null = null
  let cancelado = false
  const historial: Progreso[] = []

  const registrar = (): Progreso => {
    let duras = 0
    let blandas = 0
    for (const ind of poblacion) {
      duras += ind.duras
      blandas += ind.blandas
    }
    const p: Progreso = {
      generacion,
      mejor: { duras: mejor!.duras, blandas: mejor!.blandas },
      promedio: { duras: duras / poblacion.length, blandas: blandas / poblacion.length },
      evaluaciones: pr.evaluaciones,
      ms: reloj() - inicio,
    }
    historial.push(p)
    return p
  }

  /** Actualiza el mejor; true si mejoró. */
  const actualizarMejor = (): boolean => {
    let candidato = poblacion[0]
    for (const ind of poblacion) if (comparar(ind, candidato) < 0) candidato = ind
    if (!mejor || comparar(candidato, mejor) < 0) {
      mejor = clonar(candidato)
      return true
    }
    return false
  }

  const inicial = () => {
    for (let k = 0; k < tamano; k++) {
      const ind = construir(pr, azar)
      evaluarIndividuo(pr, ind)
      if (memetico) busquedaLocal(pr, ind, azar)
      poblacion.push(ind)
    }
  }

  const siguiente = () => {
    const orden = [...poblacion].sort(comparar)
    const nueva: Individuo[] = orden.slice(0, Math.min(ELITE, tamano)).map(clonar)
    while (nueva.length < tamano) {
      const a = torneo(poblacion, azar)
      const hijo = azar.numero() < parametros.cruza ? cruzar(pr, a, torneo(poblacion, azar), azar) : clonar(a)
      if (azar.numero() < parametros.mutacion) mutar(pr, hijo, azar, cambio)
      evaluarIndividuo(pr, hijo)
      if (memetico && azar.numero() < parametros.busquedaLocal) busquedaLocal(pr, hijo, azar)
      nueva.push(hijo)
    }
    poblacion = nueva
  }

  const corrida: Corrida = {
    problema: pr,
    semilla,
    get terminada() {
      return motivo !== null
    },
    paso() {
      if (motivo !== null) return null
      if (cancelado && generacion >= 0) {
        motivo = 'cancelado'
        return null
      }
      generacion++
      if (generacion === 0) inicial()
      else siguiente()
      if (actualizarMejor()) sinMejora = 0
      else sinMejora++
      const p = registrar()
      if (cancelado) motivo = 'cancelado'
      else if (generacion >= parametros.generaciones) motivo = 'generaciones'
      else if (opciones.limiteMs !== undefined && p.ms >= opciones.limiteMs) motivo = 'tiempo'
      else if (opciones.limiteEvaluaciones !== undefined && p.evaluaciones >= opciones.limiteEvaluaciones) motivo = 'evaluaciones'
      else if (sinMejora >= parametros.paroSinMejora) motivo = 'sinMejora'
      return p
    },
    cancelar() {
      cancelado = true
    },
    resultado() {
      if (!mejor) throw new Error('La corrida todavía no tiene población.')
      const horario = aClases(pr, mejor)
      return {
        horario,
        aptitud: evaluar(pr.ix, horario, { detalle: true }),
        historial,
        parametros,
        semilla,
        generaciones: generacion,
        evaluaciones: pr.evaluaciones,
        ms: reloj() - inicio,
        motivo: motivo ?? 'cancelado',
      }
    },
  }
  return corrida
}

export interface OpcionesEjecutar extends OpcionesCorrida {
  /** Se llama al terminar cada generación. */
  alProgreso?: (p: Progreso) => void
  /** Se consulta después de cada generación; true detiene la corrida. */
  cancelado?: () => boolean
}

/** Corre hasta terminar, de forma síncrona (Node, pruebas y experimentos). */
export function ejecutar(proyecto: Proyecto, opciones: OpcionesEjecutar = {}): ResultadoCorrida {
  const corrida = crearCorrida(proyecto, opciones)
  while (!corrida.terminada) {
    const p = corrida.paso()
    if (p) opciones.alProgreso?.(p)
    if (opciones.cancelado?.()) corrida.cancelar()
  }
  return corrida.resultado()
}
