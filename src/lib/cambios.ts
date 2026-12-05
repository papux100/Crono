// Qué cambió del proyecto respecto a la copia tomada al abrirlo, para la marca "(modificado)" de la
// barra superior y su título. Funciones puras.
//
// Cuentan los datos que se editan en la interfaz: profesores (agregados, quitados, disponibilidad y
// materias), asignaciones (profesor y subgrupos), salones, grupos, restricciones y las clases fijas.
// Las posiciones de las clases no fijas no cuentan: una corrida las cambia todas y eso ya lo dice el
// origen ("Horario generado").
//
// Usa rutas relativas (no `@/`) para que Vitest la cargue sin alias.

import type { Casilla, Clase, Grupo, Materia, Proyecto, Restriccion, Salon } from '../modelo/index.ts'
import { mismosDatosProfesor } from './pincel.ts'

const claveCasilla = ([dia, hora]: Casilla) => `${dia}:${hora}`

function mismoConjunto<T>(a: readonly T[], b: readonly T[], clave: (x: T) => string = String): boolean {
  const sa = new Set(a.map(clave))
  const sb = new Set(b.map(clave))
  return sa.size === sb.size && [...sa].every((k) => sb.has(k))
}

const mismosIds = (a: readonly { id: string }[], b: readonly { id: string }[]) =>
  mismoConjunto(
    a.map((x) => x.id),
    b.map((x) => x.id),
  )

/** Mismos datos de salón (las casillas ocupadas, sin importar el orden). */
export function mismoSalon(a: Salon, b: Salon): boolean {
  return (
    a.edificio === b.edificio &&
    a.tipo === b.tipo &&
    a.capacidad === b.capacidad &&
    !!a.capacidadPorConfirmar === !!b.capacidadPorConfirmar &&
    !!a.virtual === !!b.virtual &&
    a.computadoras === b.computadoras &&
    a.proyector === b.proyector &&
    mismoConjunto(a.ocupado, b.ocupado, claveCasilla)
  )
}

function mismaMateria(a: Materia, b: Materia): boolean {
  return (
    a.nombre === b.nombre &&
    a.semestre === b.semestre &&
    a.hc === b.hc &&
    a.hl === b.hl &&
    a.ht === b.ht &&
    a.requiereComputo === b.requiereComputo &&
    a.requiereProyector === b.requiereProyector &&
    !!a.optativa === !!b.optativa
  )
}

function mismoGrupo(a: Grupo, b: Grupo): boolean {
  return (
    a.semestre === b.semestre &&
    a.alumnos === b.alumnos &&
    a.turno === b.turno &&
    (a.salonPreferido ?? null) === (b.salonPreferido ?? null) &&
    mismoConjunto(a.materias, b.materias)
  )
}

function mismaRestriccion(a: Restriccion, b: Restriccion): boolean {
  const ids = (r: Restriccion) => ('ids' in r.aplicaA ? r.aplicaA.ids.map(String) : [])
  return (
    a.nombre === b.nombre &&
    a.tipo === b.tipo &&
    a.desde === b.desde &&
    a.hasta === b.hasta &&
    // Sin campo (se deduce) y null (no recibe grupos nuevos) son distintos.
    a.turno === b.turno &&
    a.aplicaA.tipo === b.aplicaA.tipo &&
    mismoConjunto(a.dias, b.dias) &&
    mismoConjunto(ids(a), ids(b))
  )
}

/** Las de `actuales` con el mismo id en `previos` y datos distintos. */
function algunoCambio<T extends { id: string }>(actuales: readonly T[], previos: readonly T[], igual: (a: T, b: T) => boolean): boolean {
  const porId = new Map(previos.map((x) => [x.id, x]))
  return actuales.some((x) => {
    const previo = porId.get(x.id)
    return previo !== undefined && !igual(x, previo)
  })
}

/** Lugar de una clase fija; el profesor no cuenta (lo cambia la asignación). */
const lugarFija = (c: Clase) => `${c.id}|${c.dia}|${c.hora}|${c.duracion}|${c.salon}`

const claveAsignacion = (a: { grupo: string; materia: string; componente: string }) => `${a.grupo}|${a.materia}|${a.componente}`

/**
 * Lo que cambió desde que se abrió el proyecto, en frases para el título de "(modificado)". Vacío si
 * no cambió nada de lo que se edita en la interfaz.
 */
export function cambiosDesdeAbrir(actual: Proyecto, alAbrir: Proyecto): string[] {
  const cambios: string[] = []
  const c = actual.configuracion
  const c0 = alAbrir.configuracion
  if (c.carrera !== c0.carrera || c.periodo !== c0.periodo) cambios.push('la carrera o el periodo')
  if (!mismosIds(actual.profesores, alAbrir.profesores)) cambios.push('se agregaron o quitaron profesores')
  if (algunoCambio(actual.profesores, alAbrir.profesores, mismosDatosProfesor)) cambios.push('los datos de algún profesor (nombre, disponibilidad o materias)')

  const previas = new Map(alAbrir.asignaciones.map((a) => [claveAsignacion(a), a]))
  const asignacionCambiada = actual.asignaciones.some((a) => {
    const p = previas.get(claveAsignacion(a))
    return p !== undefined && (p.profesor !== a.profesor || (p.subgrupos ?? 1) !== (a.subgrupos ?? 1))
  })
  if (asignacionCambiada) cambios.push('el profesor o los subgrupos de alguna asignación')

  if (!mismosIds(actual.materias, alAbrir.materias) || algunoCambio(actual.materias, alAbrir.materias, mismaMateria)) cambios.push('las materias')
  if (!mismosIds(actual.salones, alAbrir.salones) || algunoCambio(actual.salones, alAbrir.salones, mismoSalon)) cambios.push('los salones')
  if (!mismosIds(actual.grupos, alAbrir.grupos) || algunoCambio(actual.grupos, alAbrir.grupos, mismoGrupo)) cambios.push('los grupos')
  if (!mismosIds(actual.restricciones, alAbrir.restricciones) || algunoCambio(actual.restricciones, alAbrir.restricciones, mismaRestriccion))
    cambios.push('las restricciones')

  const fijas = (p: Proyecto) => p.horario.filter((c) => c.fija)
  if (!mismoConjunto(fijas(actual), fijas(alAbrir), lugarFija)) cambios.push('las clases fijas')
  return cambios
}

/** "a", "a y b", "a, b y c". */
export function unirLista(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join('')
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}
