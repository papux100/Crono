// Crear, editar y quitar grupos (pantalla Grupos y asignaciones), en funciones puras. No mutan la
// entrada.
//
// Claves de grupo: 9 (ISyTE) + semestre (3 a 8) + turno (1 matutino, 2 vespertino). El primer grupo de
// ese semestre y turno no lleva sufijo (931); los siguientes llevan -2, -3… (931-2). El turno sale de la
// clave con `turnoPorClave`, que lee el tercer carácter.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import {
  materiasDelSemestre,
  subgruposNecesarios,
  turnoPorClave,
  type Asignacion,
  type Componente,
  type Grupo,
  type IdGrupo,
  type IdMateria,
  type Materia,
  type Proyecto,
  type Restriccion,
  type Turno,
} from '../modelo/index.ts'

/** Orden de las claves: 931 < 931-2 < 931-10 < 932 (números como números). */
export function compararGrupos(a: IdGrupo, b: IdGrupo): number {
  return a.localeCompare(b, 'es', { numeric: true })
}

export const SEMESTRES_GRUPO = [3, 4, 5, 6, 7, 8, 9] as const

export type TurnoGrupo = Exclude<Turno, 'libre'>

/** Clave base sin sufijo: 9 + semestre + 1 (matutino) o 2 (vespertino). */
export function claveBase(semestre: number, turno: TurnoGrupo): IdGrupo {
  return `9${semestre}${turno === 'matutino' ? 1 : 2}`
}

/** La primera clave libre de la serie base, base-2, base-3… */
export function siguienteClave(semestre: number, turno: TurnoGrupo, existentes: readonly IdGrupo[]): IdGrupo {
  const base = claveBase(semestre, turno)
  const usadas = new Set(existentes)
  if (!usadas.has(base)) return base
  for (let n = 2; ; n++) if (!usadas.has(`${base}-${n}`)) return `${base}-${n}`
}

/** Semestres que se pueden elegir: de 3 a 9, solo los que tienen materias no optativas en el catálogo. */
export function semestresDisponibles(materias: readonly Materia[]): number[] {
  return SEMESTRES_GRUPO.filter((s) => materias.some((m) => m.semestre === s && !m.optativa))
}

/**
 * Turno de una restricción por grupos: su campo `turno` (solo de la interfaz) o, si no lo tiene, el
 * turno común de los grupos que lista (si todos son del mismo turno y no es libre). Una lista vacía
 * sin `turno` no tiene turno. Con `turno: null` devuelve null: no recibe grupos nuevos y no se deduce.
 */
export function turnoDeRestriccion(r: Restriccion, grupos: readonly Grupo[]): TurnoGrupo | null | undefined {
  if (r.aplicaA.tipo !== 'grupos') return undefined
  if (r.turno === null) return null
  if (r.turno && r.turno !== 'libre') return r.turno
  const ids = r.aplicaA.ids
  const turnos = new Set(ids.map((id) => grupos.find((g) => g.id === id)?.turno ?? turnoPorClave(id)))
  if (ids.length === 0 || turnos.size !== 1) return undefined
  const [turno] = turnos
  return turno === 'libre' ? undefined : turno
}

/** Mismo orden que `scripts/generar-sintetico.ts`: clase, taller y laboratorio. */
const COMPONENTES: { componente: Componente; campo: 'hc' | 'ht' | 'hl' }[] = [
  { componente: 'HC', campo: 'hc' },
  { componente: 'HT', campo: 'ht' },
  { componente: 'HL', campo: 'hl' },
]

/**
 * Asignaciones de un grupo nuevo: una por materia y componente con horas, sin profesor, con los
 * subgrupos de la regla automática (`subgruposNecesarios`). Si ni la mitad cabe (null), va entero y la
 * validación previa lo marca con `salonQueCumpla`.
 */
export function asignacionesDelGrupo(grupo: Grupo, proyecto: Pick<Proyecto, 'materias' | 'salones'>): Asignacion[] {
  const materias = new Map(proyecto.materias.map((m) => [m.id, m]))
  return grupo.materias.flatMap((id) => {
    const materia = materias.get(id)
    if (!materia) return []
    return COMPONENTES.filter(({ campo }) => materia[campo] > 0).map(({ componente }): Asignacion => {
      const subgrupos = subgruposNecesarios(materia, componente, grupo.alumnos, proyecto.salones)
      return { grupo: grupo.id, materia: id, componente, profesor: null, ...(subgrupos === 2 ? { subgrupos } : {}) }
    })
  })
}

export interface DatosGrupoNuevo {
  semestre: number
  turno: TurnoGrupo
  alumnos: number
  /** Materias que lleva (las del formulario, con las desmarcadas fuera). Sin campo: las no optativas de su semestre. */
  materias?: readonly IdMateria[]
}

/** Alumnos escritos por el usuario: entero de 1 o más, o null si no sirve. */
export function validarAlumnos(texto: string): number | null {
  if (texto.trim() === '') return null
  const n = Number(texto)
  return Number.isInteger(n) && n >= 1 ? n : null
}

/**
 * Crea un grupo con la siguiente clave libre de su semestre y turno:
 * - se inserta en orden (`compararGrupos`), con el turno de la clave y las materias elegidas (en el
 *   orden del catálogo) o, sin `datos.materias`, las no optativas de su semestre (`materiasDelSemestre`);
 * - agrega sus asignaciones (`asignacionesDelGrupo`);
 * - entra a cada restricción por grupos de su turno (`turnoDeRestriccion`), y la restricción guarda ese
 *   turno para que siga sabiéndolo aunque su lista quede vacía.
 */
export function crearGrupo(proyecto: Proyecto, datos: DatosGrupoNuevo): { proyecto: Proyecto; id: IdGrupo } {
  const id = siguienteClave(
    datos.semestre,
    datos.turno,
    proyecto.grupos.map((g) => g.id),
  )
  const materias = datos.materias
    ? proyecto.materias.filter((m) => datos.materias!.includes(m.id)).map((m) => m.id)
    : materiasDelSemestre(proyecto.materias, datos.semestre)
  const grupo: Grupo = { id, semestre: datos.semestre, alumnos: datos.alumnos, turno: turnoPorClave(id), materias }
  const i = proyecto.grupos.findIndex((g) => compararGrupos(g.id, id) > 0)
  const grupos = i < 0 ? [...proyecto.grupos, grupo] : [...proyecto.grupos.slice(0, i), grupo, ...proyecto.grupos.slice(i)]
  const restricciones = proyecto.restricciones.map((r): Restriccion => {
    const turno = turnoDeRestriccion(r, proyecto.grupos)
    if (r.aplicaA.tipo !== 'grupos' || turno !== grupo.turno) return r
    return { ...r, turno, aplicaA: { tipo: 'grupos', ids: [...r.aplicaA.ids, id] } }
  })
  return {
    proyecto: { ...proyecto, grupos, asignaciones: [...proyecto.asignaciones, ...asignacionesDelGrupo(grupo, proyecto)], restricciones },
    id,
  }
}

/** Cambia los alumnos de un grupo (no recalcula subgrupos: eso lo ofrece el aviso). */
export function cambiarAlumnos(proyecto: Proyecto, id: IdGrupo, alumnos: number): Proyecto {
  return { ...proyecto, grupos: proyecto.grupos.map((g) => (g.id === id ? { ...g, alumnos } : g)) }
}

export interface ResumenQuitarGrupo {
  asignaciones: number
  clases: number
  /** Clases fijas que también se borran. */
  fijas: number
  restricciones: Restriccion[]
}

const loNombra = (r: Restriccion, id: string) => r.aplicaA.tipo === 'grupos' && r.aplicaA.ids.includes(id)

export function resumenQuitarGrupo(proyecto: Proyecto, id: IdGrupo): ResumenQuitarGrupo {
  const clases = proyecto.horario.filter((c) => c.grupo === id)
  return {
    asignaciones: proyecto.asignaciones.filter((a) => a.grupo === id).length,
    clases: clases.length,
    fijas: clases.filter((c) => c.fija).length,
    restricciones: proyecto.restricciones.filter((r) => loNombra(r, id)),
  }
}

/**
 * Quita un grupo con sus asignaciones y sus clases (fijas incluidas). En las restricciones por grupos
 * que lo nombran, primero se guarda el turno si falta y se puede deducir, y luego sale de la lista (una
 * lista vacía se conserva y no aplica a nadie, pero recibe el próximo grupo de su turno).
 */
export function quitarGrupo(proyecto: Proyecto, id: IdGrupo): Proyecto {
  return {
    ...proyecto,
    grupos: proyecto.grupos.filter((g) => g.id !== id),
    asignaciones: proyecto.asignaciones.filter((a) => a.grupo !== id),
    horario: proyecto.horario.filter((c) => c.grupo !== id),
    restricciones: proyecto.restricciones.map((r): Restriccion => {
      if (r.aplicaA.tipo !== 'grupos' || !r.aplicaA.ids.includes(id)) return r
      const turno = turnoDeRestriccion(r, proyecto.grupos)
      return { ...r, ...(turno ? { turno } : {}), aplicaA: { tipo: 'grupos', ids: r.aplicaA.ids.filter((x) => x !== id) } }
    }),
  }
}

// ---------------------------------------------------------------------------
// Materias de un grupo
// ---------------------------------------------------------------------------
//
// `grupo.materias` es la lista de cada grupo: puede dejar fuera materias de su semestre o llevar
// optativas y materias de otros semestres. El Mapa curricular no regresa sola una materia quitada a
// mano: solo entra si deja de estar por semestre y vuelve a estarlo (ver `aplicarMaterias`).

export interface ResumenQuitarMateria {
  asignaciones: number
  clases: number
  /** Clases fijas que también se borran. */
  fijas: number
}

export function resumenQuitarMateriaDelGrupo(proyecto: Proyecto, grupo: IdGrupo, materia: IdMateria): ResumenQuitarMateria {
  const clases = proyecto.horario.filter((c) => c.grupo === grupo && c.materia === materia)
  return {
    asignaciones: proyecto.asignaciones.filter((a) => a.grupo === grupo && a.materia === materia).length,
    clases: clases.length,
    fijas: clases.filter((c) => c.fija).length,
  }
}

/** Quita una materia de un grupo: de `grupo.materias`, sus asignaciones y sus clases (fijas incluidas). */
export function quitarMateriaDelGrupo(proyecto: Proyecto, grupo: IdGrupo, materia: IdMateria): Proyecto {
  const deEsta = (x: { grupo: string; materia: string }) => x.grupo === grupo && x.materia === materia
  return {
    ...proyecto,
    grupos: proyecto.grupos.map((g) => (g.id === grupo ? { ...g, materias: g.materias.filter((m) => m !== materia) } : g)),
    asignaciones: proyecto.asignaciones.filter((a) => !deEsta(a)),
    horario: proyecto.horario.filter((c) => !deEsta(c)),
  }
}

/**
 * Agrega materias del catálogo a un grupo, al final de `grupo.materias`, con sus asignaciones sin
 * profesor y los subgrupos de la regla automática (`asignacionesDelGrupo`). No duplica materias ni
 * asignaciones; ignora ids que no están en el catálogo.
 */
export function agregarMateriasAlGrupo(proyecto: Proyecto, grupo: IdGrupo, ids: readonly IdMateria[]): Proyecto {
  const g = proyecto.grupos.find((x) => x.id === grupo)
  if (!g) return proyecto
  const catalogo = new Set(proyecto.materias.map((m) => m.id))
  const nuevas = [...new Set(ids)].filter((id) => catalogo.has(id) && !g.materias.includes(id))
  if (nuevas.length === 0) return proyecto
  const existentes = new Set(proyecto.asignaciones.filter((a) => a.grupo === grupo).map((a) => `${a.materia}|${a.componente}`))
  const asignaciones = asignacionesDelGrupo({ ...g, materias: nuevas }, proyecto).filter((a) => !existentes.has(`${a.materia}|${a.componente}`))
  return {
    ...proyecto,
    grupos: proyecto.grupos.map((x) => (x.id === grupo ? { ...x, materias: [...x.materias, ...nuevas] } : x)),
    asignaciones: [...proyecto.asignaciones, ...asignaciones],
  }
}

export interface SeccionMaterias {
  semestre: number
  /** Primero las obligatorias y después las optativas, cada una en el orden del catálogo. */
  materias: Materia[]
}

/** Materias del catálogo que el grupo no lleva, por semestre: primero el suyo y luego los demás en orden. */
export function materiasParaAgregar(proyecto: Pick<Proyecto, 'materias'>, grupo: Grupo): SeccionMaterias[] {
  const faltan = proyecto.materias.filter((m) => !grupo.materias.includes(m.id))
  const semestres = [...new Set(faltan.map((m) => m.semestre))].sort((a, b) => (a === grupo.semestre ? -1 : b === grupo.semestre ? 1 : a - b))
  return semestres.map((semestre) => {
    const del = faltan.filter((m) => m.semestre === semestre)
    return { semestre, materias: [...del.filter((m) => !m.optativa), ...del.filter((m) => m.optativa)] }
  })
}

/** Materias obligatorias de su semestre que el grupo no lleva (aviso informativo, no es error). */
export function materiasFaltantes(proyecto: Pick<Proyecto, 'materias'>, grupo: Grupo): Materia[] {
  return proyecto.materias.filter((m) => m.semestre === grupo.semestre && !m.optativa && !grupo.materias.includes(m.id))
}

/** Marcas de una materia en la tabla del grupo: "optativa" y "de 4.º" si no es de su semestre. */
export function etiquetasMateria(materia: Materia, grupo: Pick<Grupo, 'semestre'>): string[] {
  return [...(materia.optativa ? ['optativa'] : []), ...(materia.semestre !== grupo.semestre ? [`de ${materia.semestre}.º`] : [])]
}
