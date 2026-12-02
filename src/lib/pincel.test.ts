// Pruebas del pincel de disponibilidad (pantalla Profesores).
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { cantidad, clase, evaluarCon } from '../algoritmo/prueba-util.ts'
import type { Casilla, Dia, Profesor } from '../modelo/index.ts'
import {
  aplicarPincel,
  casillasColumna,
  casillasFila,
  casillasRectangulo,
  disponibilidadModificada,
  resumenAviso,
  violacionesDelProfesor,
  type Disponibilidad,
} from './pincel.ts'

const DIAS: Dia[] = ['lun', 'mar', 'mie', 'jue', 'vie']
const vacia = (): Disponibilidad => ({ ocupado: [], prefiereNo: [] })

describe('aplicarPincel', () => {
  test('No disponible escribe en ocupado y Prefiere no en prefiereNo', () => {
    expect(aplicarPincel(vacia(), 'ocupado', [['lun', 7]])).toEqual({ ocupado: [['lun', 7]], prefiereNo: [] })
    expect(aplicarPincel(vacia(), 'prefiereNo', [['mar', 9]])).toEqual({ ocupado: [], prefiereNo: [['mar', 9]] })
  })

  test('los dos pinceles se excluyen', () => {
    const inicio: Disponibilidad = { ocupado: [['lun', 7], ['lun', 8]], prefiereNo: [['mar', 9]] }
    expect(aplicarPincel(inicio, 'prefiereNo', [['lun', 8]])).toEqual({ ocupado: [['lun', 7]], prefiereNo: [['lun', 8], ['mar', 9]] })
    expect(aplicarPincel(inicio, 'ocupado', [['mar', 9]])).toEqual({ ocupado: [['lun', 7], ['lun', 8], ['mar', 9]], prefiereNo: [] })
  })

  test('Borrar quita la casilla de las dos listas y deja las demás', () => {
    const inicio: Disponibilidad = { ocupado: [['lun', 7], ['lun', 8]], prefiereNo: [['mar', 9]] }
    expect(aplicarPincel(inicio, 'borrar', [['lun', 8], ['mar', 9], ['vie', 20]])).toEqual({ ocupado: [['lun', 7]], prefiereNo: [] })
  })

  test('idempotente, sin duplicados y ordenado por día y hora', () => {
    const una = aplicarPincel(vacia(), 'ocupado', [['vie', 8], ['lun', 9], ['lun', 7], ['lun', 9]])
    expect(una.ocupado).toEqual([['lun', 7], ['lun', 9], ['vie', 8]])
    expect(aplicarPincel(una, 'ocupado', [['lun', 7], ['vie', 8]])).toEqual(una)
  })

  test('no muta la entrada', () => {
    const inicio: Disponibilidad = { ocupado: [['lun', 7]], prefiereNo: [['mar', 9]] }
    const copia = structuredClone(inicio)
    aplicarPincel(inicio, 'borrar', [['lun', 7], ['mar', 9]])
    aplicarPincel(inicio, 'ocupado', [['mar', 9]])
    expect(inicio).toEqual(copia)
  })
})

describe('casillas de columna, fila y rectángulo', () => {
  test('columna completa: todas las horas del día dentro del horario', () => {
    const col = casillasColumna('mie', 7, 21)
    expect(col).toHaveLength(14)
    expect(col[0]).toEqual(['mie', 7])
    expect(col.at(-1)).toEqual(['mie', 20])
  })

  test('fila completa: la hora en todos los días activos', () => {
    expect(casillasFila(DIAS, 12)).toEqual(DIAS.map((d) => [d, 12]))
  })

  test('pintar una columna y una fila completas', () => {
    const r = aplicarPincel(aplicarPincel(vacia(), 'ocupado', casillasColumna('lun', 7, 21)), 'prefiereNo', casillasFila(DIAS, 7))
    expect(r.ocupado).toHaveLength(13)
    expect(r.ocupado.some(([d, h]) => d === 'lun' && h === 7)).toBe(false)
    expect(r.prefiereNo).toEqual(DIAS.map((d) => [d, 7]))
  })

  test('rectángulo en cualquier dirección da las mismas casillas', () => {
    const esperado: Casilla[] = [['mar', 9], ['mar', 10], ['mie', 9], ['mie', 10], ['jue', 9], ['jue', 10]]
    expect(casillasRectangulo(DIAS, 7, 21, ['mar', 9], ['jue', 10])).toEqual(esperado)
    expect(casillasRectangulo(DIAS, 7, 21, ['jue', 10], ['mar', 9])).toEqual(esperado)
    expect(casillasRectangulo(DIAS, 7, 21, ['jue', 9], ['mar', 10])).toEqual(esperado)
  })

  test('rectángulo recortado al horario y a los días activos', () => {
    expect(casillasRectangulo(DIAS, 7, 21, ['vie', 19], ['vie', 23])).toEqual([['vie', 19], ['vie', 20]])
    expect(casillasRectangulo(DIAS, 7, 21, ['lun', 7], ['sab', 8])).toEqual([])
  })
})

describe('violacionesDelProfesor (de la evaluación compartida)', () => {
  // P01: ocupado vie 7, máximo 4 h por día. A P02 se le agrega ocupado mie 9.
  const clases = [
    // 2 h el viernes de 7 a 9: pisa solo la casilla ocupada de las 7.
    clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'vie', hora: 7, duracion: 2 }),
    // 5 h el lunes para P01: 1 h por encima de su máximo.
    clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
    clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 9, duracion: 2 }),
    clase({ grupo: '932', materia: 'mat', componente: 'HT', dia: 'lun', hora: 14, duracion: 1 }),
    // P02 en una hora no disponible.
    clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'mie', hora: 9, duracion: 2 }),
  ]
  const r = evaluarCon(clases, (p) => {
    p.profesores[1].ocupado = [['mie', 9]]
  })

  test('toma las dos reglas del profesor y suma lo mismo que el desglose', () => {
    const p01 = violacionesDelProfesor(r, 'P01')
    expect(new Set(p01.map((v) => v.regla))).toEqual(new Set(['disponibilidadProfesor', 'maxHorasDia']))
    const p02 = violacionesDelProfesor(r, 'P02')
    expect(p02.map((v) => v.regla)).toEqual(['disponibilidadProfesor'])
    const suma = (vs: typeof p01, regla: string) => vs.filter((v) => v.regla === regla).reduce((s, v) => s + v.cantidad, 0)
    expect(suma(p01, 'disponibilidadProfesor') + suma(p02, 'disponibilidadProfesor')).toBe(cantidad(r, 'disponibilidadProfesor'))
    expect(suma(p01, 'maxHorasDia')).toBe(cantidad(r, 'maxHorasDia'))
  })

  test('no mezcla las violaciones de otros profesores ni otras reglas', () => {
    expect(violacionesDelProfesor(r, 'P01').every((v) => v.profesor === 'P01')).toBe(true)
    expect(violacionesDelProfesor(r, 'P99')).toEqual([])
  })

  test('las reglas excluidas no cuentan', () => {
    expect(violacionesDelProfesor(r, 'P01', ['maxHorasDia']).map((v) => v.regla)).toEqual(['disponibilidadProfesor'])
  })

  test('resumen por regla: horas, clases y días', () => {
    const resumen = resumenAviso(violacionesDelProfesor(r, 'P01'))
    expect(resumen).toEqual([
      { regla: 'disponibilidadProfesor', horas: 1, clases: 1, dias: 1 },
      { regla: 'maxHorasDia', horas: 1, clases: 3, dias: 1 },
    ])
    expect(resumenAviso([])).toEqual([])
  })
})

describe('disponibilidadModificada', () => {
  const base = (): Profesor[] => [
    { id: 'P01', maxHorasDia: 4, ocupado: [['lun', 7], ['mar', 8]], prefiereNo: [['mie', 9]] },
    { id: 'P02', ocupado: [], prefiereNo: [] },
  ]

  test('el mismo contenido en otro orden no es cambio', () => {
    const otro = base()
    otro[0].ocupado.reverse()
    expect(disponibilidadModificada(otro, base())).toBe(false)
  })

  test('una casilla, maxHorasDia o un profesor de más o de menos sí son cambio', () => {
    const casilla = base()
    casilla[1] = { ...casilla[1], ...aplicarPincel(casilla[1], 'prefiereNo', [['vie', 20]]) }
    expect(disponibilidadModificada(casilla, base())).toBe(true)

    const maximo = base()
    delete maximo[0].maxHorasDia
    expect(disponibilidadModificada(maximo, base())).toBe(true)

    expect(disponibilidadModificada(base().slice(0, 1), base())).toBe(true)
    expect(disponibilidadModificada([...base().slice(0, 1), { id: 'P03', ocupado: [], prefiereNo: [] }], base())).toBe(true)
  })

  test('materias que puede impartir: ausente contra vacío es cambio; mismo conjunto en otro orden, no', () => {
    const vacio = base()
    vacio[0].materias = []
    expect(disponibilidadModificada(vacio, base())).toBe(true)

    const conLista = (orden: string[]) => {
      const p = base()
      p[0].materias = orden
      return p
    }
    expect(disponibilidadModificada(conLista(['mat', 'bd']), conLista(['bd', 'mat']))).toBe(false)
    expect(disponibilidadModificada(conLista(['mat']), conLista(['mat', 'bd']))).toBe(true)
  })
})
