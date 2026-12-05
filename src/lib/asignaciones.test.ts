// Pruebas de las materias que puede impartir cada profesor y del cambio de profesor de una asignación.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import { clase, proyectoBase } from '../algoritmo/prueba-util.ts'
import type { Clase, Proyecto } from '../modelo/index.ts'
import {
  asignacionesModificadas,
  cambiarProfesorAsignacion,
  filasDelGrupo,
  materiasAsignadas,
  profesoresPara,
  puedeImpartir,
  revisarAsignaciones,
  soloFijas,
  violacionesProfesorDeClases,
} from './asignaciones.ts'

// proyectoBase(): P01 imparte mat (HC 931, HT 931 y 932), prog HC y red HC; P02 imparte prog HL y
// bd HL de 931 (en subgrupos) y mat HC de 932.
const conHorario = (clases: Clase[], cambiar?: (p: Proyecto) => void): Proyecto => {
  const p = proyectoBase()
  cambiar?.(p)
  p.horario = clases
  return p
}

describe('puedeImpartir', () => {
  test('sin lista, cualquiera; con lista, solo esas; con lista vacía, ninguna', () => {
    expect(puedeImpartir({}, 'mat')).toBe(true)
    expect(puedeImpartir({ materias: ['mat', 'bd'] }, 'mat')).toBe(true)
    expect(puedeImpartir({ materias: ['bd'] }, 'mat')).toBe(false)
    expect(puedeImpartir({ materias: [] }, 'mat')).toBe(false)
  })

  test('profesoresPara filtra con la misma regla', () => {
    const p = proyectoBase()
    p.profesores[0].materias = ['red']
    expect(profesoresPara(p, 'red').map((x) => x.id)).toEqual(['P01', 'P02'])
    expect(profesoresPara(p, 'mat').map((x) => x.id)).toEqual(['P02'])
    p.profesores[1].materias = []
    expect(profesoresPara(p, 'mat')).toEqual([])
  })

  test('materiasAsignadas: las que hoy imparte, en el orden del proyecto', () => {
    const p = proyectoBase()
    expect(materiasAsignadas(p, 'P01')).toEqual(['mat', 'prog', 'red'])
    expect(materiasAsignadas(p, 'P02')).toEqual(['mat', 'prog', 'bd'])
    expect(materiasAsignadas(p, 'P99')).toEqual([])
  })
})

describe('revisarAsignaciones', () => {
  test('sin lista no hay errores', () => {
    expect(revisarAsignaciones(proyectoBase())).toEqual([])
  })

  test('error por cada asignación con una materia fuera de la lista', () => {
    const p = proyectoBase()
    p.profesores[1].materias = ['prog', 'bd']
    const errores = revisarAsignaciones(p)
    expect(errores).toHaveLength(1)
    expect(errores[0]).toMatchObject({ nivel: 'error', regla: 'profesorNoImparte', grupo: '932', profesor: 'P02', materia: 'mat', componente: 'HC' })
    expect(errores[0].mensaje).toBe('932 · Matemáticas C: P02 no puede impartir Matemáticas.')
  })

  test('lista vacía con una asignación: error', () => {
    const p = proyectoBase()
    p.profesores[1].materias = []
    p.asignaciones = p.asignaciones.filter((a) => a.profesor !== 'P02' || (a.grupo === '932' && a.materia === 'mat'))
    expect(revisarAsignaciones(p).map((e) => e.mensaje)).toEqual(['932 · Matemáticas C: P02 no puede impartir Matemáticas.'])
  })

  test('las asignaciones sin profesor no se revisan', () => {
    const p = proyectoBase()
    p.profesores.forEach((x) => (x.materias = []))
    expect(revisarAsignaciones(p).some((e) => e.mensaje.includes('Tres'))).toBe(false)
    expect(revisarAsignaciones(p)).toHaveLength(p.asignaciones.filter((a) => a.profesor).length)
  })
})

describe('cambiarProfesorAsignacion', () => {
  const clases = () => [
    clase({ id: 'progA', grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 9, duracion: 2 }),
    clase({ id: 'progB', grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 9, duracion: 2, fija: true }),
    clase({ id: 'bdA', grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'mie', hora: 9, duracion: 2 }),
    clase({ id: 'progC', grupo: '931', materia: 'prog', componente: 'HC', dia: 'jue', hora: 7, duracion: 2 }),
  ]

  test('cambia la asignación y sus clases A y B (también la fija), y nada más', () => {
    const antes = conHorario(clases())
    const copia = structuredClone(antes)
    const despues = cambiarProfesorAsignacion(antes, { grupo: '931', materia: 'prog', componente: 'HL' }, 'P01')
    expect(antes).toEqual(copia)

    expect(despues.asignaciones.find((a) => a.grupo === '931' && a.materia === 'prog' && a.componente === 'HL')?.profesor).toBe('P01')
    expect(despues.asignaciones.filter((a, i) => a.profesor !== antes.asignaciones[i].profesor)).toHaveLength(1)
    const profesorDe = (id: string) => despues.horario.find((c) => c.id === id)
    expect(profesorDe('progA')?.profesor).toBe('P01')
    expect(profesorDe('progB')).toMatchObject({ profesor: 'P01', fija: true, dia: 'mar', hora: 9 })
    expect(profesorDe('bdA')?.profesor).toBe('P02')
    expect(profesorDe('progC')?.profesor).toBe('P01')
  })

  test('la evaluación no marca clases sin asignación por profesor distinto', () => {
    const despues = cambiarProfesorAsignacion(conHorario(clases()), { grupo: '931', materia: 'prog', componente: 'HL' }, null)
    expect(evaluarProyecto(despues).desglose.claseSinAsignacion.cantidad).toBe(0)
  })
})

describe('violaciones de profesor de unas clases (de la evaluación)', () => {
  // 931 mat HC (P01) y 932 mat HC (P02) el lunes de 7 a 9; P02 tiene además bd A en una hora no disponible.
  const proyecto = conHorario(
    [
      clase({ id: 'mat931', grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ id: 'mat932', grupo: '932', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ id: 'bdA', grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'mie', hora: 9, duracion: 1 }),
    ],
    (p) => (p.profesores[1].ocupado = [['mie', 9]]),
  )
  const del932 = new Set(['mat932'])

  test('el cambio que crea un choque de profesor aparece; antes no había', () => {
    expect(violacionesProfesorDeClases(evaluarProyecto(proyecto, { detalle: true }), del932)).toEqual([])
    const despues = cambiarProfesorAsignacion(proyecto, { grupo: '932', materia: 'mat', componente: 'HC' }, 'P01')
    const vs = violacionesProfesorDeClases(evaluarProyecto(despues, { detalle: true }), del932)
    expect(vs.map((v) => v.regla)).toEqual(['choqueProfesor'])
    expect(vs[0].cantidad).toBe(2)
  })

  test('las de otras clases o reglas excluidas no salen', () => {
    const r = evaluarProyecto(proyecto, { detalle: true })
    expect(violacionesProfesorDeClases(r, new Set(['bdA'])).map((v) => v.regla)).toEqual(['disponibilidadProfesor'])
    expect(violacionesProfesorDeClases(r, new Set(['bdA']), ['disponibilidadProfesor'])).toEqual([])
    expect(violacionesProfesorDeClases(r, new Set(['mat931']))).toEqual([])
  })

  test('soloFijas: verdadero solo si todas las clases involucradas son fijas', () => {
    const despues = cambiarProfesorAsignacion(proyecto, { grupo: '932', materia: 'mat', componente: 'HC' }, 'P01')
    const vs = violacionesProfesorDeClases(evaluarProyecto(despues, { detalle: true }), del932)
    expect(soloFijas(vs, despues.horario)).toBe(false)
    const fijas = despues.horario.map((c) => ({ ...c, fija: true }))
    expect(soloFijas(vs, fijas)).toBe(true)
    const una = despues.horario.map((c) => (c.id === 'mat932' ? { ...c, fija: true } : c))
    expect(soloFijas(vs, una)).toBe(false)
    expect(soloFijas([], fijas)).toBe(false)
  })
})

describe('filasDelGrupo y asignacionesModificadas', () => {
  test('filas en el orden de las materias del grupo y C, L, T, con sus horas', () => {
    const filas = filasDelGrupo(proyectoBase(), '931')
    expect(filas.map((f) => `${f.asignacion.materia} ${f.asignacion.componente} ${f.horas}`)).toEqual([
      'mat HC 2',
      'mat HT 1',
      'prog HC 2',
      'prog HL 2',
      'bd HL 2',
      'tres HC 3',
      'red HC 4',
      'cinco HC 5',
    ])
  })

  test('detecta un profesor distinto o una asignación de más o de menos', () => {
    const base = proyectoBase().asignaciones
    expect(asignacionesModificadas(structuredClone(base), base)).toBe(false)
    expect(asignacionesModificadas(cambiarProfesorAsignacion(proyectoBase(), { grupo: '931', materia: 'red', componente: 'HC' }, 'P02').asignaciones, base)).toBe(true)
    expect(asignacionesModificadas(base.slice(1), base)).toBe(true)
  })

  test('detecta un cambio de subgrupos; ausente es igual a 1', () => {
    const base = proyectoBase().asignaciones
    const i = base.findIndex((a) => a.subgrupos === undefined)
    expect(asignacionesModificadas(base.map((a, j) => (j === i ? { ...a, subgrupos: 1 as const } : a)), base)).toBe(false)
    expect(asignacionesModificadas(base.map((a, j) => (j === i ? { ...a, subgrupos: 2 as const } : a)), base)).toBe(true)
  })
})
