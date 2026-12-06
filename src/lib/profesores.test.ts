// Pruebas de agregar y quitar profesores.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { clase, proyectoBase } from '../algoritmo/prueba-util.ts'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import type { Proyecto } from '../modelo/index.ts'
import {
  agregarProfesor,
  cambiarNombreProfesor,
  conNombresDeProfesor,
  nombreCortoProfesor,
  nombreProfesor,
  quitarProfesor,
  resumenQuitarProfesor,
  siguienteIdProfesor,
  vecinoAlQuitar,
} from './profesores.ts'

describe('siguienteIdProfesor', () => {
  test('el mayor más 1, con 2 dígitos', () => {
    expect(siguienteIdProfesor([])).toBe('P01')
    expect(siguienteIdProfesor(['P01', 'P02'])).toBe('P03')
    expect(siguienteIdProfesor(['P18', 'P03'])).toBe('P19')
  })

  test('con huecos no los rellena, y pasa de P99 a P100', () => {
    expect(siguienteIdProfesor(['P01', 'P05'])).toBe('P06')
    expect(siguienteIdProfesor(['P99'])).toBe('P100')
    expect(siguienteIdProfesor(['P100', 'P07'])).toBe('P101')
  })

  test('ignora ids que no son P##', () => {
    expect(siguienteIdProfesor(['X9', 'P2a', 'p07', 'P03'])).toBe('P04')
  })
})

describe('agregarProfesor', () => {
  test('disponible toda la semana, sin máximo y puede impartir cualquier materia; no muta', () => {
    const base = proyectoBase()
    const copia = structuredClone(base)
    const { proyecto, id } = agregarProfesor(base)
    expect(id).toBe('P03')
    expect(proyecto.profesores.at(-1)).toEqual({ id: 'P03', ocupado: [], prefiereNo: [] })
    expect(proyecto.profesores).toHaveLength(3)
    expect(base).toEqual(copia)
  })
})

describe('quitarProfesor', () => {
  const conClases = (): Proyecto => {
    const p = proyectoBase()
    p.horario = [
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 2, fija: true }),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mie', hora: 7, duracion: 2 }),
    ]
    p.restricciones.push({ id: 'dos', nombre: 'Junta', dias: ['vie'], desde: 7, hasta: 8, tipo: 'obligatoria', aplicaA: { tipo: 'profesores', ids: ['P01', 'P02'] } })
    return p
  }

  test('resumen: asignaciones, clases, fijas y restricciones que lo nombran', () => {
    const r = resumenQuitarProfesor(conClases(), 'P02')
    expect(r.asignaciones).toBe(3)
    expect(r.clases).toBe(2)
    expect(r.fijas).toBe(1)
    expect(r.restricciones.map((x) => x.id)).toEqual(['prof', 'dos'])
  })

  test('sus asignaciones y clases quedan sin profesor y sale de las restricciones; no muta', () => {
    const base = conClases()
    const copia = structuredClone(base)
    const p = quitarProfesor(base, 'P02')
    expect(base).toEqual(copia)
    expect(p.profesores.map((x) => x.id)).toEqual(['P01'])
    expect(p.asignaciones.some((a) => a.profesor === 'P02')).toBe(false)
    expect(p.asignaciones.filter((a) => a.profesor === null)).toHaveLength(base.asignaciones.filter((a) => a.profesor === null).length + 3)
    expect(p.horario.map((c) => c.profesor)).toEqual([null, null, 'P01'])
    // La fija conserva su lugar y sigue fija.
    expect(p.horario[1]).toEqual({ ...base.horario[1], profesor: null })
    expect(JSON.stringify(p)).not.toContain('"P02"')
  })

  test('una restricción cuya lista queda vacía se conserva y no aplica a nadie', () => {
    const p = quitarProfesor(conClases(), 'P02')
    expect(p.restricciones.find((r) => r.id === 'prof')?.aplicaA).toEqual({ tipo: 'profesores', ids: [] })
    expect(p.restricciones.find((r) => r.id === 'dos')?.aplicaA).toEqual({ tipo: 'profesores', ids: ['P01'] })
  })

  test('el proyecto resultante se evalúa sin clases sin asignación', () => {
    const r = evaluarProyecto(quitarProfesor(conClases(), 'P02'), { detalle: true })
    expect(r.desglose.claseSinAsignacion.cantidad).toBe(0)
  })
})

describe('vecinoAlQuitar', () => {
  test('el siguiente, o el anterior si era el último', () => {
    expect(vecinoAlQuitar(['P01', 'P02', 'P03'], 'P02')).toBe('P03')
    expect(vecinoAlQuitar(['P01', 'P02', 'P03'], 'P03')).toBe('P02')
    expect(vecinoAlQuitar(['P01'], 'P01')).toBeNull()
  })
})

describe('nombre del profesor', () => {
  const profesores = [{ id: 'P1', nombre: 'Ana' }, { id: 'P10' }, { id: 'P05', nombre: 'Luis Pérez' }, { id: 'E-1.x', nombre: 'Raro' }]

  test('nombreProfesor: con nombre, sin nombre y sin profesor', () => {
    expect(nombreProfesor(profesores, 'P05')).toBe('P05 · Luis Pérez')
    expect(nombreProfesor(profesores, 'P10')).toBe('P10')
    expect(nombreProfesor(profesores, 'P99')).toBe('P99')
    expect(nombreProfesor(profesores, null)).toBe('Sin profesor')
  })

  test('nombreCortoProfesor (tarjetas de la cuadrícula): solo el nombre, o el id si no tiene', () => {
    expect(nombreCortoProfesor(profesores, 'P05')).toBe('Luis Pérez')
    expect(nombreCortoProfesor(profesores, 'P10')).toBe('P10')
    expect(nombreCortoProfesor(profesores, 'P99')).toBe('P99')
  })

  test('cambiarNombreProfesor quita espacios de los extremos y borra el campo si queda vacío; no muta', () => {
    const p = proyectoBase()
    const id = p.profesores[0].id
    const conNombre = cambiarNombreProfesor(p, id, '  Ana López ')
    expect(conNombre.profesores[0].nombre).toBe('Ana López')
    expect(p.profesores[0].nombre).toBeUndefined()
    const sinNombre = cambiarNombreProfesor(conNombre, id, '   ')
    expect('nombre' in sinNombre.profesores[0]).toBe(false)
    expect(sinNombre.profesores[0].id).toBe(id)
  })

  test('conNombresDeProfesor solo cambia ids completos de profesores con nombre', () => {
    expect(conNombresDeProfesor('P1 y P10 chocan; P05: 3 h.', profesores)).toBe('P1 · Ana y P10 chocan; P05 · Luis Pérez: 3 h.')
    expect(conNombresDeProfesor('(P1, P05 y P10)', profesores)).toBe('(P1 · Ana, P05 · Luis Pérez y P10)')
    expect(conNombresDeProfesor('XP1, P1a, P1-2', profesores)).toBe('XP1, P1a, P1-2')
    expect(conNombresDeProfesor('E-1.x no puede', profesores)).toBe('E-1.x · Raro no puede')
    expect(conNombresDeProfesor('Sin cambios', [{ id: 'P01' }])).toBe('Sin cambios')
  })
})
