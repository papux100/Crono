// Mapa curricular (pantalla Mapa curricular), en funciones puras que no mutan la entrada: agregar,
// editar, quitar y mover materias, con los cambios propagados a los grupos existentes.
//
// Todas las operaciones pasan por `aplicarMaterias(proyecto, materiasNuevas)`, que compara el catálogo
// de antes con el nuevo y ajusta grupos, asignaciones, clases y `Profesor.materias`. Devuelve también
// el efecto (qué entra, qué sale y qué se borra en cada grupo) para la confirmación previa.
//
// Una materia está "por semestre" en un grupo si no es optativa y su semestre es el del grupo. Reglas:
// - Entra a un grupo la materia que pasa a estar por semestre en él (nueva, movida a su semestre u
//   optativa que deja de serlo), con sus asignaciones sin profesor y subgrupos por capacidad.
// - Sale de un grupo la materia que estaba por semestre en él y cambia de semestre. Las agregadas a mano
//   (optativas o de otro semestre) se respetan. Si una materia pasa a optativa, los grupos la conservan.
// - Quitar una materia la saca de todos los grupos que la tengan, con sus asignaciones y clases (fijas
//   incluidas), y de `Profesor.materias`.
// - Cambiar horas afecta a todos los grupos que tienen la materia: un componente que pasa de 0 a más
//   horas crea su asignación sin profesor; el que pasa a 0 borra asignación y clases (fijas incluidas);
//   el que cambia de número conserva el profesor y quita sus clases no fijas. Si las fijas pasan de las
//   horas nuevas, no se tocan y el efecto lo avisa.
// - El id de una materia nunca cambia: `idDeMateria` solo se usa al crearla.
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import { nombreClase, type Asignacion, type Clase, type Componente, type IdMateria, type Materia, type Proyecto } from '../modelo/index.ts'
import { unirLista } from './cambios.ts'
import { asignacionesDelGrupo } from './grupos.ts'
import { nombreProfesor } from './profesores.ts'

export const SEMESTRE_MIN = 3
/** La clave del grupo tiene un solo dígito de semestre. */
export const SEMESTRE_MAX = 9
export const MAX_HORAS_COMPONENTE = 20

export const COMPONENTES_MATERIA: { componente: Componente; campo: 'hc' | 'hl' | 'ht' }[] = [
  { componente: 'HC', campo: 'hc' },
  { componente: 'HL', campo: 'hl' },
  { componente: 'HT', campo: 'ht' },
]

export type DatosMateria = Omit<Materia, 'id'>

// ---------------------------------------------------------------------------
// Id y validación
// ---------------------------------------------------------------------------

/** Slug del nombre (sin acentos, minúsculas, guiones), único sin distinguir mayúsculas: base, base-2… */
export function idDeMateria(nombre: string, existentes: readonly string[]): IdMateria {
  const base =
    nombre
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'materia'
  const usados = new Set(existentes.map((x) => x.toLowerCase()))
  if (!usados.has(base)) return base
  for (let n = 2; ; n++) if (!usados.has(`${base}-${n}`)) return `${base}-${n}`
}

export interface TextoMateria {
  nombre: string
  hc: string
  hl: string
  ht: string
}

/** Errores de los campos escritos (nombre no vacío; horas enteras de 0 a 20 y al menos una); vacío si sirven. */
export function validarMateria(datos: TextoMateria): Partial<Record<keyof TextoMateria | 'horas', string>> {
  const errores: Partial<Record<keyof TextoMateria | 'horas', string>> = {}
  if (!datos.nombre.trim()) errores.nombre = 'El nombre no puede quedar vacío.'
  const horas: number[] = []
  for (const campo of ['hc', 'hl', 'ht'] as const) {
    const n = Number(datos[campo])
    if (datos[campo].trim() === '' || !Number.isInteger(n) || n < 0 || n > MAX_HORAS_COMPONENTE)
      errores[campo] = `Las horas van de 0 a ${MAX_HORAS_COMPONENTE}, en enteros.`
    else horas.push(n)
  }
  if (horas.length === 3 && horas.every((h) => h === 0)) errores.horas = 'La materia necesita al menos una hora de clase, laboratorio o taller.'
  return errores
}

/** Quita `optativa: false` y los espacios del nombre, para guardar la materia igual que en `datos/`. */
function limpiar(m: Materia): Materia {
  const { optativa, ...resto } = m
  return { ...resto, nombre: m.nombre.trim(), ...(optativa ? { optativa: true } : {}) }
}

// ---------------------------------------------------------------------------
// Efecto de un cambio del catálogo
// ---------------------------------------------------------------------------

/** Lo que le pasa a una materia en un grupo. */
export interface CambioEnGrupo {
  grupo: string
  materia: IdMateria
  /** Entra al grupo, sale del grupo, o se queda y le cambian las horas. */
  tipo: 'entra' | 'sale' | 'horas'
  asignacionesNuevas: number
  asignacionesBorradas: number
  /** Clases que salen del horario con su asignación o su materia (fijas incluidas). */
  clasesQuitadas: number
  /** De esas, las fijas. */
  fijasQuitadas: number
  /** Clases no fijas que se quitan para volver a programarlas (componente que cambia de horas; conserva el profesor). */
  clasesReprogramadas: number
  /** Nombres de los componentes (y subgrupos) cuyas fijas suman más que las horas nuevas: no se tocan. */
  fijasQueExceden: string[]
}

export interface Efecto {
  cambios: CambioEnGrupo[]
  /** Profesores cuya lista de materias que pueden impartir queda vacía. */
  profesoresSinMaterias: string[]
}

export const efectoVacio = (e: Efecto) => e.cambios.length === 0 && e.profesoresSinMaterias.length === 0

const sinCambios = (grupo: string, materia: IdMateria, tipo: CambioEnGrupo['tipo']): CambioEnGrupo => ({
  grupo,
  materia,
  tipo,
  asignacionesNuevas: 0,
  asignacionesBorradas: 0,
  clasesQuitadas: 0,
  fijasQuitadas: 0,
  clasesReprogramadas: 0,
  fijasQueExceden: [],
})

const claveGM = (grupo: string, materia: string) => `${grupo}|${materia}`
const claveGMC = (grupo: string, materia: string, componente: Componente) => `${grupo}|${materia}|${componente}`

/**
 * Cambia el catálogo de materias por `nuevas` y ajusta grupos, asignaciones, clases y
 * `Profesor.materias` según las reglas del encabezado. Devuelve el proyecto y el efecto.
 */
export function aplicarMaterias(proyecto: Proyecto, nuevas: readonly Materia[]): { proyecto: Proyecto; efecto: Efecto } {
  const antes = new Map(proyecto.materias.map((m) => [m.id, m]))
  const despues = new Map(nuevas.map((m) => [m.id, m]))
  const porSemestre = (m: Materia | undefined, semestre: number) => !!m && !m.optativa && m.semestre === semestre

  const cambios: CambioEnGrupo[] = []
  const salen = new Set<string>() // grupo|materia: se borran todas sus asignaciones y clases
  const borrar = new Set<string>() // grupo|materia|componente: se borra la asignación y sus clases
  const reprogramar = new Set<string>() // grupo|materia|componente: se quitan sus clases no fijas
  const asignacionesNuevas: Asignacion[] = []
  const asignacion = new Map(proyecto.asignaciones.map((a) => [claveGMC(a.grupo, a.materia, a.componente), a]))
  const clasesDe = (pred: (c: Clase) => boolean) => proyecto.horario.filter(pred)

  const grupos = proyecto.grupos.map((g) => {
    // Materias quitadas del catálogo que el grupo todavía nombra (en su lista, asignaciones o clases).
    const quitadas = new Set(
      [...g.materias, ...proyecto.asignaciones.filter((a) => a.grupo === g.id).map((a) => a.materia), ...proyecto.horario.filter((c) => c.grupo === g.id).map((c) => c.materia)].filter(
        (id) => !despues.has(id),
      ),
    )
    const sale = (id: IdMateria) => quitadas.has(id) || (porSemestre(antes.get(id), g.semestre) && despues.get(id)!.semestre !== g.semestre)
    const quedan = g.materias.filter((id) => !sale(id))
    const entran = nuevas.filter((m) => porSemestre(m, g.semestre) && !porSemestre(antes.get(m.id), g.semestre) && !quedan.includes(m.id)).map((m) => m.id)

    for (const id of new Set([...g.materias.filter(sale), ...quitadas])) {
      salen.add(claveGM(g.id, id))
      const clases = clasesDe((c) => c.grupo === g.id && c.materia === id)
      cambios.push({
        grupo: g.id,
        materia: id,
        tipo: 'sale',
        asignacionesNuevas: 0,
        asignacionesBorradas: proyecto.asignaciones.filter((a) => a.grupo === g.id && a.materia === id).length,
        clasesQuitadas: clases.length,
        fijasQuitadas: clases.filter((c) => c.fija).length,
        clasesReprogramadas: 0,
        fijasQueExceden: [],
      })
    }

    for (const id of quedan) {
      const a = antes.get(id)
      const d = despues.get(id)
      if (!a || !d || COMPONENTES_MATERIA.every(({ campo }) => a[campo] === d[campo])) continue
      const cambio: CambioEnGrupo = { ...sinCambios(g.id, id, 'horas') }
      for (const { componente, campo } of COMPONENTES_MATERIA) {
        const viejas = a[campo]
        const nuevasHoras = d[campo]
        if (viejas === nuevasHoras) continue
        const clave = claveGMC(g.id, id, componente)
        const actual = asignacion.get(clave)
        const delComponente = clasesDe((c) => c.grupo === g.id && c.materia === id && c.componente === componente)
        if (nuevasHoras === 0) {
          if (!actual) continue
          borrar.add(clave)
          cambio.asignacionesBorradas++
          cambio.clasesQuitadas += delComponente.length
          cambio.fijasQuitadas += delComponente.filter((c) => c.fija).length
        } else if (viejas === 0 || !actual) {
          if (actual) continue
          const [nueva] = asignacionesDelGrupo({ ...g, materias: [id] }, { materias: [d], salones: proyecto.salones }).filter((x) => x.componente === componente)
          if (nueva) {
            asignacionesNuevas.push(nueva)
            cambio.asignacionesNuevas++
          }
        } else {
          reprogramar.add(clave)
          cambio.clasesReprogramadas += delComponente.filter((c) => !c.fija).length
          // Fijas que ya no caben en las horas nuevas, por subgrupo: no se tocan.
          for (const subgrupo of new Set(delComponente.filter((c) => c.fija).map((c) => c.subgrupo))) {
            const horasFijas = delComponente.filter((c) => c.fija && c.subgrupo === subgrupo).reduce((s, c) => s + c.duracion, 0)
            if (horasFijas > nuevasHoras) cambio.fijasQueExceden.push(nombreClase(g.id, d.nombre, componente, subgrupo))
          }
        }
      }
      cambios.push(cambio)
    }

    for (const id of entran) {
      const nuevasDelGrupo = asignacionesDelGrupo({ ...g, materias: [id] }, { materias: [...nuevas], salones: proyecto.salones }).filter(
        (x) => !asignacion.has(claveGMC(x.grupo, x.materia, x.componente)),
      )
      asignacionesNuevas.push(...nuevasDelGrupo)
      cambios.push({ ...sinCambios(g.id, id, 'entra'), asignacionesNuevas: nuevasDelGrupo.length })
    }

    const materias = [...quedan, ...entran]
    return materias.length === g.materias.length && materias.every((m, i) => m === g.materias[i]) ? g : { ...g, materias }
  })

  const asignaciones = [
    ...proyecto.asignaciones.filter((a) => !salen.has(claveGM(a.grupo, a.materia)) && !borrar.has(claveGMC(a.grupo, a.materia, a.componente))),
    ...asignacionesNuevas,
  ]
  const horario = proyecto.horario.filter((c) => {
    if (salen.has(claveGM(c.grupo, c.materia))) return false
    const clave = claveGMC(c.grupo, c.materia, c.componente)
    return !borrar.has(clave) && !(reprogramar.has(clave) && !c.fija)
  })

  const profesoresSinMaterias: string[] = []
  const profesores = proyecto.profesores.map((p) => {
    if (!p.materias || p.materias.every((m) => despues.has(m))) return p
    const materias = p.materias.filter((m) => despues.has(m))
    if (materias.length === 0) profesoresSinMaterias.push(p.id)
    return { ...p, materias }
  })

  return {
    proyecto: { ...proyecto, materias: nuevas.map(limpiar), grupos, asignaciones, profesores, horario },
    efecto: { cambios, profesoresSinMaterias },
  }
}


// ---------------------------------------------------------------------------
// Operaciones
// ---------------------------------------------------------------------------

/**
 * Columnas del mapa: los semestres que tienen materias o grupos, más los vacíos agregados en la sesión
 * (`extra`), en orden.
 */
export function semestresDelMapa(proyecto: Pick<Proyecto, 'materias' | 'grupos'>, extra: readonly number[] = []): number[] {
  return [...new Set([...proyecto.materias.map((m) => m.semestre), ...proyecto.grupos.map((g) => g.semestre), ...extra])].sort((a, b) => a - b)
}

/** Agrega una materia con id generado del nombre. */
export function agregarMateria(proyecto: Proyecto, datos: DatosMateria): { proyecto: Proyecto; efecto: Efecto; id: IdMateria } {
  const id = idDeMateria(
    datos.nombre,
    proyecto.materias.map((m) => m.id),
  )
  return { ...aplicarMaterias(proyecto, [...proyecto.materias, { id, ...datos }]), id }
}

/** Edita una materia. El id nunca cambia. */
export function editarMateria(proyecto: Proyecto, id: IdMateria, cambios: Partial<DatosMateria>): { proyecto: Proyecto; efecto: Efecto } {
  return aplicarMaterias(
    proyecto,
    proyecto.materias.map((m) => (m.id === id ? { ...m, ...cambios, id } : m)),
  )
}

/** Quita materias del catálogo (y de grupos, asignaciones, clases y `Profesor.materias`). */
export function quitarMaterias(proyecto: Proyecto, ids: readonly IdMateria[]): { proyecto: Proyecto; efecto: Efecto } {
  return aplicarMaterias(
    proyecto,
    proyecto.materias.filter((m) => !ids.includes(m.id)),
  )
}

export const quitarMateria = (proyecto: Proyecto, id: IdMateria) => quitarMaterias(proyecto, [id])

// ---------------------------------------------------------------------------
// Texto del efecto
// ---------------------------------------------------------------------------

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/**
 * "4 asignaciones y 6 clases (1 fija)" (las partes en cero no se dicen). Con `fijasConComa`, "…, 1 fija",
 * para cuando la frase ya va entre paréntesis (`textoEfectoPorGrupo`).
 */
function borrados(asignaciones: number, clases: number, fijas: number, fijasConComa = false): string {
  const partes = [asignaciones && plural(asignaciones, 'asignación', 'asignaciones'), clases && plural(clases, 'clase', 'clases')].filter(Boolean) as string[]
  if (partes.length === 0) return ''
  const conteoFijas = plural(fijas, 'fija', 'fijas')
  return `${unirLista(partes)}${fijas ? (fijasConComa ? `, ${conteoFijas}` : ` (${conteoFijas})`) : ''}`
}

/** Partes de una frase: "a", "a, y b", "a, b, y c" (la última, separada con ", y"). */
function unirPartes(partes: readonly string[]): string {
  return partes.length <= 1 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')}, y ${partes.at(-1)}`
}

const suma = (cs: readonly CambioEnGrupo[], k: 'asignacionesNuevas' | 'asignacionesBorradas' | 'clasesQuitadas' | 'fijasQuitadas' | 'clasesReprogramadas') => cs.reduce((s, c) => s + c[k], 0)

/**
 * El efecto en frases, para la confirmación: por materia, a qué grupos entra, de cuáles sale y qué
 * pasa con sus horas; luego los profesores que quedan sin materias. Si cambia más de una materia,
 * cada frase empieza con su nombre.
 */
export function textoEfecto(efecto: Efecto, proyecto: Pick<Proyecto, 'materias' | 'profesores'>): string[] {
  const lineas: string[] = []
  const materias = [...new Set(efecto.cambios.map((c) => c.materia))]
  const nombre = (id: string) => proyecto.materias.find((m) => m.id === id)?.nombre ?? id
  for (const materia of materias) {
    const prefijo = materias.length > 1 ? `${nombre(materia)}: ` : ''
    const de = (tipo: CambioEnGrupo['tipo']) => efecto.cambios.filter((c) => c.materia === materia && c.tipo === tipo)
    const grupos = (cs: readonly CambioEnGrupo[]) => unirLista(cs.map((c) => c.grupo))
    const frase = (texto: string) => lineas.push(prefijo ? `${prefijo}${texto.charAt(0).toLowerCase()}${texto.slice(1)}` : texto)

    const entran = de('entra')
    if (entran.length) {
      const n = suma(entran, 'asignacionesNuevas')
      frase(`Se agrega a ${grupos(entran)} sin profesor (${plural(n, 'asignación', 'asignaciones')}).`)
    }
    const salen = de('sale')
    if (salen.length) {
      const detalle = borrados(suma(salen, 'asignacionesBorradas'), suma(salen, 'clasesQuitadas'), suma(salen, 'fijasQuitadas'))
      frase(`Se quita de ${grupos(salen)}${detalle ? `: ${detalle}` : ''}.`)
    }
    const horas = de('horas')
    if (horas.length) {
      const partes: string[] = []
      const nuevas = suma(horas, 'asignacionesNuevas')
      if (nuevas) partes.push(`se crea${nuevas === 1 ? '' : 'n'} ${plural(nuevas, 'asignación', 'asignaciones')} sin profesor`)
      const detalle = borrados(suma(horas, 'asignacionesBorradas'), suma(horas, 'clasesQuitadas'), suma(horas, 'fijasQuitadas'))
      if (detalle) partes.push(`se borra${suma(horas, 'asignacionesBorradas') + suma(horas, 'clasesQuitadas') === 1 ? '' : 'n'} ${detalle}`)
      const reprogramadas = suma(horas, 'clasesReprogramadas')
      if (reprogramadas) partes.push(`se quita${reprogramadas === 1 ? '' : 'n'} ${plural(reprogramadas, 'clase no fija', 'clases no fijas')} para volver a programarlas, con el mismo profesor`)
      frase(`Cambian sus horas en ${grupos(horas)}${partes.length ? `: ${unirPartes(partes)}` : ''}.`)
      for (const nombreFija of horas.flatMap((c) => c.fijasQueExceden))
        frase(`Las clases fijas de ${nombreFija} suman más horas que las nuevas: no se tocan y la evaluación marcará las horas de más.`)
    }
  }
  for (const id of efecto.profesoresSinMaterias) lineas.push(`${nombreProfesor(proyecto.profesores, id)} queda sin materias que pueda impartir.`)
  if (lineas.length === 0) lineas.push('No cambia ningún grupo.')
  return lineas
}

// ---------------------------------------------------------------------------
// Mover materias y semestres (Fase 4)
// ---------------------------------------------------------------------------

/** Cambia el semestre de una materia, con la misma propagación: sale de los grupos del anterior y entra a los del nuevo. */
export function moverMateria(proyecto: Proyecto, id: IdMateria, semestre: number): { proyecto: Proyecto; efecto: Efecto } {
  return editarMateria(proyecto, id, { semestre })
}

/** El siguiente semestre para "Agregar semestre": el mayor más 1 (3 si no hay), o null si pasaría de 9. */
export function siguienteSemestre(columnas: readonly number[]): number | null {
  const siguiente = columnas.length ? Math.max(...columnas) + 1 : SEMESTRE_MIN
  return siguiente <= SEMESTRE_MAX ? siguiente : null
}

/** Un semestre se puede quitar solo si no tiene grupos. */
export const puedeQuitarSemestre = (proyecto: Pick<Proyecto, 'grupos'>, semestre: number) => !proyecto.grupos.some((g) => g.semestre === semestre)

/** Quita un semestre sin grupos: borra sus materias (optativas incluidas) con `quitarMaterias`. */
export function quitarSemestre(proyecto: Proyecto, semestre: number): { proyecto: Proyecto; efecto: Efecto; materias: Materia[] } {
  const materias = proyecto.materias.filter((m) => m.semestre === semestre)
  return {
    ...quitarMaterias(
      proyecto,
      materias.map((m) => m.id),
    ),
    materias,
  }
}

/**
 * Lleva la columna `desde` a la posición `hasta` (índices de `columnas`). La posición k conserva su
 * número de semestre `columnas[k]`: entre vecinas se intercambian; más lejos, las de en medio se
 * recorren. Las materias toman el semestre de su nueva columna; los grupos conservan su clave y su
 * semestre y reciben las materias que ahora tocan a su semestre (con la propagación de
 * `aplicarMaterias`). Las restricciones por semestre se quedan con su número.
 */
export function reordenarColumnas(
  proyecto: Proyecto,
  columnas: readonly number[],
  desde: number,
  hasta: number,
): { proyecto: Proyecto; efecto: Efecto; nuevoSemestre: Map<number, number> } {
  const orden = [...columnas]
  const [movida] = orden.splice(desde, 1)
  orden.splice(hasta, 0, movida)
  // La columna que queda en la posición k (antes el semestre orden[k]) pasa a ser el semestre columnas[k].
  const nuevoSemestre = new Map(orden.map((anterior, k) => [anterior, columnas[k]]))
  const r = aplicarMaterias(
    proyecto,
    proyecto.materias.map((m) => (nuevoSemestre.has(m.semestre) ? { ...m, semestre: nuevoSemestre.get(m.semestre)! } : m)),
  )
  return { ...r, nuevoSemestre }
}

/** Semestres de `columnas` que quedan sin materias ni grupos (para conservarlos como columnas vacías). */
export function columnasVacias(proyecto: Pick<Proyecto, 'materias' | 'grupos'>, columnas: readonly number[]): number[] {
  return columnas.filter((s) => !proyecto.materias.some((m) => m.semestre === s) && !proyecto.grupos.some((g) => g.semestre === s))
}

/**
 * El efecto por grupo (para cambios de muchas materias, como reordenar columnas): "931: salen Lenguaje
 * C y Organización de Computadoras (6 asignaciones y 10 clases, 1 fija); entran Paradigmas de la
 * Programación sin profesor (3 asignaciones)."
 */
export function textoEfectoPorGrupo(efecto: Efecto, proyecto: Pick<Proyecto, 'materias' | 'profesores'>): string[] {
  const nombre = (id: string) => proyecto.materias.find((m) => m.id === id)?.nombre ?? id
  const lineas: string[] = []
  for (const grupo of [...new Set(efecto.cambios.map((c) => c.grupo))]) {
    const de = (tipo: CambioEnGrupo['tipo']) => efecto.cambios.filter((c) => c.grupo === grupo && c.tipo === tipo)
    const partes: string[] = []
    const salen = de('sale')
    if (salen.length) {
      const detalle = borrados(suma(salen, 'asignacionesBorradas'), suma(salen, 'clasesQuitadas'), suma(salen, 'fijasQuitadas'), true)
      partes.push(`sale${salen.length === 1 ? '' : 'n'} ${unirLista(salen.map((c) => nombre(c.materia)))}${detalle ? ` (${detalle})` : ''}`)
    }
    const entran = de('entra')
    if (entran.length) {
      const n = suma(entran, 'asignacionesNuevas')
      partes.push(`entra${entran.length === 1 ? '' : 'n'} ${unirLista(entran.map((c) => nombre(c.materia)))} sin profesor (${plural(n, 'asignación', 'asignaciones')})`)
    }
    const horas = de('horas')
    if (horas.length) partes.push(`cambian las horas de ${unirLista(horas.map((c) => nombre(c.materia)))}`)
    lineas.push(`${grupo}: ${partes.join('; ')}.`)
  }
  for (const id of efecto.profesoresSinMaterias) lineas.push(`${nombreProfesor(proyecto.profesores, id)} queda sin materias que pueda impartir.`)
  if (lineas.length === 0) lineas.push('No cambia ningún grupo.')
  return lineas
}

