// Acomodar clases a mano en Horarios (docs/contexto.md, sección 6), en funciones puras que no mutan la
// entrada:
// - bloques por asignar: las horas de cada asignación (y subgrupo) que todavía no tienen clase, partidas
//   con la partición preferida del modelo;
// - colocar un bloque, mover una clase, regresarla a por asignar y cambiarle el salón. Lo colocado o
//   movido a mano queda fijo: al ejecutar con "respetar fijas", el algoritmo no lo mueve y completa el
//   resto;
// - la vista previa de cada casilla mientras se coloca o se mueve (ok, choque o fuera).
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import { evaluar } from '../algoritmo/aptitud.ts'
import { prepararIndice } from '../algoritmo/indice.ts'
import type { Regla } from '../algoritmo/reglas.ts'
import {
  alumnosPorBloque,
  particion,
  salonCumple,
  type Clase,
  type Componente,
  type Configuracion,
  type Dia,
  type IdSalon,
  type Proyecto,
  type Salon,
} from '../modelo/index.ts'
import { salonLibre } from './salones.ts'

/** Un bloque de horas sin clase de una asignación (o de uno de sus subgrupos). */
export interface BloquePorAsignar {
  /** Estable mientras no cambien las horas que faltan: grupo|materia|componente|subgrupo|n. */
  clave: string
  grupo: string
  materia: string
  componente: Componente
  subgrupo?: 1 | 2
  profesor: string | null
  duracion: number
}

const HORAS: Record<Componente, 'hc' | 'hl' | 'ht'> = { HC: 'hc', HL: 'hl', HT: 'ht' }

/**
 * Por cada asignación y subgrupo (A y B si lleva `subgrupos: 2`), las horas del componente que no cubren
 * sus clases del horario, partidas con `particion` (2 + 1, 2 + 2…). En el orden de las asignaciones.
 */
export function bloquesPorAsignar(proyecto: Proyecto): BloquePorAsignar[] {
  const materias = new Map(proyecto.materias.map((m) => [m.id, m]))
  const cubiertas = new Map<string, number>()
  for (const c of proyecto.horario) {
    const k = `${c.grupo}|${c.materia}|${c.componente}|${c.subgrupo ?? 0}`
    cubiertas.set(k, (cubiertas.get(k) ?? 0) + c.duracion)
  }
  return proyecto.asignaciones.flatMap((a) => {
    const materia = materias.get(a.materia)
    if (!materia) return []
    const horas = materia[HORAS[a.componente]]
    const subgrupos: (1 | 2 | undefined)[] = a.subgrupos === 2 ? [1, 2] : [undefined]
    return subgrupos.flatMap((sg) => {
      const base = `${a.grupo}|${a.materia}|${a.componente}|${sg ?? 0}`
      const faltan = horas - (cubiertas.get(base) ?? 0)
      if (faltan <= 0) return []
      return particion(faltan).map(
        (duracion, n): BloquePorAsignar => ({
          clave: `${base}|${n}`,
          grupo: a.grupo,
          materia: a.materia,
          componente: a.componente,
          ...(sg ? { subgrupo: sg } : {}),
          profesor: a.profesor,
          duracion,
        }),
      )
    })
  })
}

/**
 * Los bloques de lo que se ve: en la vista por grupo, los del grupo; por profesor, los del profesor; por
 * salón, todos. Con "Ver todos", todos en cualquier vista.
 */
export function delaVista(bloques: readonly BloquePorAsignar[], vista: { tipo: 'grupo' | 'profesor' | 'salon'; id: string | null }, todos: boolean): BloquePorAsignar[] {
  if (todos || vista.tipo === 'salon') return [...bloques]
  if (!vista.id) return []
  return bloques.filter((b) => (vista.tipo === 'grupo' ? b.grupo : b.profesor) === vista.id)
}

/** El bloque cabe completo en el horario configurado (horaFin es exclusiva). */
export function cabeEnHorario(configuracion: Pick<Configuracion, 'horaInicio' | 'horaFin'>, hora: number, duracion: number): boolean {
  return hora >= configuracion.horaInicio && hora + duracion <= configuracion.horaFin
}

/** Lo que hace falta para elegir salón: la clase en su nuevo lugar (con o sin id). */
type ClaseSinSalon = Omit<Clase, 'id' | 'salon' | 'fija'> & { id?: string }

function cumplePara(proyecto: Proyecto, clase: ClaseSinSalon) {
  const grupo = proyecto.grupos.find((g) => g.id === clase.grupo)
  const materia = proyecto.materias.find((m) => m.id === clase.materia)
  const alumnos = grupo ? alumnosPorBloque(grupo.alumnos, clase.subgrupo ? 2 : 1) : 0
  return (s: Salon) => (materia ? salonCumple(s, materia, clase.componente, alumnos) : s.virtual || s.capacidad >= alumnos)
}

export interface EleccionSalon {
  salon: IdSalon | null
  aviso: string | null
}

/**
 * El mejor salón físico para la clase en su lugar:
 * 1. libre (`salonLibre`) y que cumpla capacidad y equipo, el de menor capacidad (el más justo). En HC y
 *    HT, primero los que no tienen computadoras: una sala de cómputo solo si no hay otro libre, porque
 *    se penaliza (`salaComputoSinLaboratorio`) y hace falta para los laboratorios;
 * 2. si ninguno que cumpla está libre, el primero de ese mismo orden, con el aviso de que está ocupado;
 * 3. si ninguno cumple, el primer salón físico, con el aviso;
 * 4. sin salones físicos, null.
 */
export function elegirSalon(proyecto: Proyecto, clase: ClaseSinSalon): EleccionSalon {
  const fisicos = proyecto.salones.filter((s) => !s.virtual)
  if (!fisicos.length) return { salon: null, aviso: 'No hay salones físicos: agrégalos en Salones.' }
  const cumple = cumplePara(proyecto, clase)
  const evitarComputo = clase.componente !== 'HL'
  const orden = (a: Salon, b: Salon) =>
    (evitarComputo ? Number(a.computadoras) - Number(b.computadoras) : 0) || a.capacidad - b.capacidad
  const cumplen = fisicos.filter(cumple).sort(orden)
  if (!cumplen.length) return { salon: fisicos[0].id, aviso: `Ningún salón cumple capacidad y equipo; se usó ${fisicos[0].id}.` }
  const otras = proyecto.horario.filter((c) => c.id !== clase.id)
  const libre = cumplen.find((s) => salonLibre(proyecto, s, clase, otras))
  if (libre) return { salon: libre.id, aviso: null }
  return { salon: cumplen[0].id, aviso: `${cumplen[0].id} está ocupado a esa hora.` }
}

export interface ResultadoColocar {
  proyecto: Proyecto
  /** La clase colocada o movida; null si no se pudo (sin salones físicos o la clase ya no existe). */
  clase: Clase | null
  aviso: string | null
}

/** Id nuevo para una clase colocada a mano: <grupo>-<materia>-<componente>[-A|B]-m<n>. */
function idNuevo(proyecto: Proyecto, b: BloquePorAsignar): string {
  const base = `${b.grupo}-${b.materia}-${b.componente}${b.subgrupo ? `-${b.subgrupo === 1 ? 'A' : 'B'}` : ''}-m`
  const usados = new Set(proyecto.horario.map((c) => c.id))
  for (let n = 1; ; n++) if (!usados.has(`${base}${n}`)) return `${base}${n}`
}

/**
 * Coloca un bloque por asignar como clase, con el profesor de su asignación. El salón es el dado
 * (vista por salón) o el de `elegirSalon`. Queda fija con `fijar` (la preferencia "Fijar lo que acomodo
 * a mano", activada por defecto); sin ella, queda no fija.
 */
export function colocarBloque(proyecto: Proyecto, bloque: BloquePorAsignar, dia: Dia, hora: number, salon?: IdSalon, fijar = true): ResultadoColocar {
  const lugar: ClaseSinSalon = {
    grupo: bloque.grupo,
    materia: bloque.materia,
    componente: bloque.componente,
    ...(bloque.subgrupo ? { subgrupo: bloque.subgrupo } : {}),
    profesor: bloque.profesor,
    dia,
    hora,
    duracion: bloque.duracion,
  }
  const eleccion = salon ? { salon, aviso: null } : elegirSalon(proyecto, lugar)
  if (!eleccion.salon) return { proyecto, clase: null, aviso: eleccion.aviso }
  const clase: Clase = { id: idNuevo(proyecto, bloque), ...lugar, salon: eleccion.salon, fija: fijar }
  return { proyecto: { ...proyecto, horario: [...proyecto.horario, clase] }, clase, aviso: eleccion.aviso }
}

/**
 * Salón de una clase movida sin salón dado (vistas por grupo y por profesor): conserva el suyo si está
 * libre en el lugar nuevo; si no, `elegirSalon`, con su aviso.
 */
function salonAlMover(proyecto: Proyecto, clase: Clase, dia: Dia, hora: number): EleccionSalon {
  const movida = { ...clase, dia, hora }
  const actual = proyecto.salones.find((s) => s.id === clase.salon)
  const otras = proyecto.horario.filter((c) => c.id !== clase.id)
  if (actual && salonLibre(proyecto, actual, movida, otras)) return { salon: actual.id, aviso: null }
  const eleccion = elegirSalon(proyecto, movida)
  return eleccion.salon ? eleccion : { salon: clase.salon, aviso: eleccion.aviso }
}

/**
 * Mueve una clase a otro día y hora; con `fijar` queda fija y sin él conserva si era fija o no. Con
 * salón (vista por salón) toma ese salón; sin él, conserva el suyo si está libre a la nueva hora o usa
 * `elegirSalon` y devuelve el aviso.
 */
export function moverClase(proyecto: Proyecto, id: string, dia: Dia, hora: number, salon?: IdSalon, fijar = true): ResultadoColocar {
  const actual = proyecto.horario.find((c) => c.id === id)
  if (!actual) return { proyecto, clase: null, aviso: null }
  const eleccion = salon ? { salon, aviso: null } : salonAlMover(proyecto, actual, dia, hora)
  const clase: Clase = { ...actual, dia, hora, salon: eleccion.salon ?? actual.salon, fija: fijar || actual.fija }
  return { proyecto: { ...proyecto, horario: proyecto.horario.map((c) => (c.id === id ? clase : c)) }, clase, aviso: eleccion.aviso }
}

/** Quita la clase del horario: sus horas vuelven a por asignar. */
export function regresarClase(proyecto: Proyecto, id: string): Proyecto {
  return { ...proyecto, horario: proyecto.horario.filter((c) => c.id !== id) }
}

/** Cambia el salón de una clase (desde Detalles); con `fijar` queda fija, como lo demás acomodado a mano, y sin él conserva su estado. */
export function cambiarSalonClase(proyecto: Proyecto, id: string, salon: IdSalon, fijar = true): Proyecto {
  return { ...proyecto, horario: proyecto.horario.map((c) => (c.id === id ? { ...c, salon, fija: fijar || c.fija } : c)) }
}

export interface OpcionSalon {
  id: IdSalon
  /** Libre a la hora de la clase (sin `ocupado`, restricción por salones ni otra clase). */
  libre: boolean
  /** Cumple capacidad y equipo. Solo el salón actual puede no cumplir. */
  cumple: boolean
}

/**
 * Salones para el select de Detalles: los físicos que cumplen capacidad y equipo, más el actual aunque
 * no cumpla o sea virtual. En el orden del proyecto.
 */
export function salonesParaClase(proyecto: Proyecto, clase: Clase): OpcionSalon[] {
  const cumple = cumplePara(proyecto, clase)
  const otras = proyecto.horario.filter((c) => c.id !== clase.id)
  return proyecto.salones
    .filter((s) => s.id === clase.salon || (!s.virtual && cumple(s)))
    .map((s) => ({ id: s.id, libre: salonLibre(proyecto, s, clase, otras), cumple: cumple(s) }))
}

/** Lo que se coloca o se mueve: un bloque por asignar (por su clave) o una clase del horario. */
export type Movimiento = { tipo: 'bloque'; clave: string } | { tipo: 'clase'; id: string }

/**
 * Aplica un movimiento en una casilla: coloca el bloque o mueve la clase. Null si el bloque o la clase
 * ya no existen.
 */
export function aplicarMovimiento(proyecto: Proyecto, mov: Movimiento, dia: Dia, hora: number, salon?: IdSalon, fijar = true): ResultadoColocar | null {
  if (mov.tipo === 'clase') {
    return proyecto.horario.some((c) => c.id === mov.id) ? moverClase(proyecto, mov.id, dia, hora, salon, fijar) : null
  }
  const bloque = bloquesPorAsignar(proyecto).find((b) => b.clave === mov.clave)
  return bloque ? colocarBloque(proyecto, bloque, dia, hora, salon, fijar) : null
}

/** Duración de lo que se mueve, o null si ya no existe. */
export function duracionDe(proyecto: Proyecto, mov: Movimiento): number | null {
  if (mov.tipo === 'clase') return proyecto.horario.find((c) => c.id === mov.id)?.duracion ?? null
  return bloquesPorAsignar(proyecto).find((b) => b.clave === mov.clave)?.duracion ?? null
}

export type EstadoCasilla = 'ok' | 'choque' | 'fuera'

/** Clave de una casilla de inicio en la vista previa. */
export const casilla = (dia: Dia, hora: number) => `${dia}-${hora}`

/**
 * Para cada casilla de inicio del horario (días activos, de horaInicio a horaFin): 'fuera' si el bloque
 * se sale del horario; 'ok' si ponerlo ahí, con el salón que tendría, no sube las violaciones duras
 * respecto al horario sin él; 'choque' si las sube.
 *
 * Las duras se cuentan sin `horasSinCubrir`: colocar un bloque baja las horas sin cubrir en su
 * duración y cancelaría un choque nuevo del mismo tamaño. Tampoco cuentan las reglas excluidas del
 * proyecto (las de profesor en el horario publicado).
 */
export function vistaPrevia(proyecto: Proyecto, mov: Movimiento, excluidas: readonly Regla[] = [], salon?: IdSalon): Map<string, EstadoCasilla> {
  const estados = new Map<string, EstadoCasilla>()
  const { dias, horaInicio, horaFin } = proyecto.configuracion

  let plantilla: Clase
  let base: Clase[]
  if (mov.tipo === 'clase') {
    const c = proyecto.horario.find((x) => x.id === mov.id)
    if (!c) return estados
    plantilla = c
    base = proyecto.horario.filter((x) => x.id !== mov.id)
  } else {
    const b = bloquesPorAsignar(proyecto).find((x) => x.clave === mov.clave)
    if (!b) return estados
    const { clave: _clave, ...datos } = b
    plantilla = { id: '__vista-previa__', ...datos, salon: '', dia: dias[0], hora: horaInicio, fija: true }
    base = proyecto.horario
  }

  const ix = prepararIndice(proyecto)
  const excluir: Regla[] = ['horasSinCubrir', ...excluidas]
  const durasBase = evaluar(ix, base, { excluir }).duras
  const sinElla = { ...proyecto, horario: base }
  for (const dia of dias) {
    for (let hora = horaInicio; hora < horaFin; hora++) {
      if (!cabeEnHorario(proyecto.configuracion, hora, plantilla.duracion)) {
        estados.set(casilla(dia, hora), 'fuera')
        continue
      }
      let s = salon ?? null
      if (!s) s = mov.tipo === 'clase' ? salonAlMover(proyecto, plantilla, dia, hora).salon : elegirSalon(sinElla, { ...plantilla, dia, hora }).salon
      const puesta: Clase = { ...plantilla, dia, hora, salon: s ?? '' }
      const duras = evaluar(ix, [...base, puesta], { excluir }).duras
      estados.set(casilla(dia, hora), duras > durasBase ? 'choque' : 'ok')
    }
  }
  return estados
}
