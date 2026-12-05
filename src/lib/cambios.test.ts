// Pruebas de "(modificado)": qué cambió respecto a la copia al abrir.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { clase, proyectoBase } from '../algoritmo/prueba-util.ts'
import type { Proyecto } from '../modelo/index.ts'
import { cambiosDesdeAbrir, mismoSalon, unirLista } from './cambios.ts'

const base = (): Proyecto => {
  const p = proyectoBase()
  p.horario = [
    clase({ id: 'f1', grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, fija: true }),
    clase({ id: 'n1', grupo: '931', materia: 'mat', componente: 'HT', dia: 'mar', hora: 7, duracion: 1 }),
  ]
  return p
}

const cambiosCon = (cambiar: (p: Proyecto) => void) => {
  const alAbrir = base()
  const actual = structuredClone(alAbrir)
  cambiar(actual)
  return cambiosDesdeAbrir(actual, alAbrir)
}

describe('cambiosDesdeAbrir', () => {
  test('sin cambios, vacío; el orden de listas y casillas no cuenta', () => {
    expect(cambiosCon(() => {})).toEqual([])
    expect(
      cambiosCon((p) => {
        p.salones.reverse()
        p.grupos[0].materias.reverse()
        p.salones.find((s) => s.id === 'OCUPADO')!.ocupado = [['lun', 9]]
      }),
    ).toEqual([])
  })

  test('profesores agregados o quitados, y disponibilidad', () => {
    expect(cambiosCon((p) => p.profesores.pop())).toEqual(['se agregaron o quitaron profesores'])
    expect(cambiosCon((p) => (p.profesores[0].ocupado = []))).toEqual(['los datos de algún profesor (nombre, disponibilidad o materias)'])
    expect(cambiosCon((p) => (p.profesores[1].materias = []))).toEqual(['los datos de algún profesor (nombre, disponibilidad o materias)'])
  })

  test('nombre de un profesor', () => {
    expect(cambiosCon((p) => (p.profesores[0].nombre = 'Ana'))).toEqual(['los datos de algún profesor (nombre, disponibilidad o materias)'])
  })

  test('materias: agregar, quitar o editar; el orden no cuenta', () => {
    expect(cambiosCon((p) => p.materias.reverse())).toEqual([])
    expect(cambiosCon((p) => p.materias.pop())).toEqual(['las materias'])
    expect(cambiosCon((p) => (p.materias[0].hc += 1))).toEqual(['las materias'])
    expect(cambiosCon((p) => (p.materias[0].nombre = 'Otra'))).toEqual(['las materias'])
    expect(cambiosCon((p) => (p.materias[0].optativa = false))).toEqual([])
  })

  test('carrera o periodo', () => {
    expect(cambiosCon((p) => (p.configuracion.carrera = 'ISC'))).toEqual(['la carrera o el periodo'])
    expect(cambiosCon((p) => (p.configuracion.periodo = '2027-1'))).toEqual(['la carrera o el periodo'])
  })

  test('profesor o subgrupos de una asignación', () => {
    expect(cambiosCon((p) => (p.asignaciones[0].profesor = null))).toEqual(['el profesor o los subgrupos de alguna asignación'])
    expect(cambiosCon((p) => (p.asignaciones[0].subgrupos = 2))).toEqual(['el profesor o los subgrupos de alguna asignación'])
    expect(cambiosCon((p) => (p.asignaciones[0].subgrupos = 1))).toEqual([])
  })

  test('salones, grupos y restricciones', () => {
    expect(cambiosCon((p) => (p.salones[0].capacidad = 30))).toEqual(['los salones'])
    expect(cambiosCon((p) => (p.salones[0].ocupado = [['vie', 20]]))).toEqual(['los salones'])
    expect(cambiosCon((p) => p.salones.pop())).toEqual(['los salones'])
    expect(cambiosCon((p) => (p.grupos[0].alumnos = 30))).toEqual(['los grupos'])
    expect(cambiosCon((p) => (p.restricciones[3].aplicaA = { tipo: 'salones', ids: [] }))).toEqual(['las restricciones'])
    // Sin campo turno (se deduce) contra null (no recibe grupos nuevos).
    expect(cambiosCon((p) => (p.restricciones[3].turno = null))).toEqual(['las restricciones'])
  })

  test('clases fijas: fijar, desfijar y mover una fija; las no fijas no cuentan', () => {
    expect(cambiosCon((p) => (p.horario[1].fija = true))).toEqual(['las clases fijas'])
    expect(cambiosCon((p) => (p.horario[0].fija = false))).toEqual(['las clases fijas'])
    expect(cambiosCon((p) => (p.horario[0].salon = 'AULA2'))).toEqual(['las clases fijas'])
    expect(cambiosCon((p) => (p.horario[0].profesor = 'P02'))).toEqual([])
    expect(cambiosCon((p) => (p.horario[1].dia = 'vie'))).toEqual([])
    expect(cambiosCon((p) => p.horario.pop())).toEqual([])
  })

  test('varios cambios a la vez', () => {
    expect(
      cambiosCon((p) => {
        p.grupos[0].alumnos = 30
        p.salones[0].capacidad = 30
      }),
    ).toEqual(['los salones', 'los grupos'])
  })
})

describe('mismoSalon y unirLista', () => {
  test('mismoSalon compara los datos editables', () => {
    const s = proyectoBase().salones[0]
    expect(mismoSalon(s, { ...s })).toBe(true)
    expect(mismoSalon(s, { ...s, capacidadPorConfirmar: false })).toBe(true)
    expect(mismoSalon(s, { ...s, capacidadPorConfirmar: true })).toBe(false)
    expect(mismoSalon(s, { ...s, virtual: true })).toBe(false)
    expect(mismoSalon(s, { ...s, edificio: 'E1' })).toBe(false)
  })

  test('unirLista', () => {
    expect(unirLista([])).toBe('')
    expect(unirLista(['a'])).toBe('a')
    expect(unirLista(['a', 'b'])).toBe('a y b')
    expect(unirLista(['a', 'b', 'c'])).toBe('a, b y c')
  })
})
