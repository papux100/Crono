// Pruebas de la búsqueda por id de las listas.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { filtrarPorId } from './listas.ts'

const items = [{ id: 'P01' }, { id: 'P02' }, { id: 'P12' }, { id: 'E45-LAB ISYTE' }]

describe('filtrarPorId', () => {
  test('vacío o solo espacios: todos, en el mismo orden y en un arreglo nuevo', () => {
    expect(filtrarPorId(items, '')).toEqual(items)
    expect(filtrarPorId(items, '   ')).toEqual(items)
    expect(filtrarPorId(items, '')).not.toBe(items)
  })

  test('contiene el texto, sin distinguir mayúsculas', () => {
    expect(filtrarPorId(items, '2').map((x) => x.id)).toEqual(['P02', 'P12'])
    expect(filtrarPorId(items, 'p0').map((x) => x.id)).toEqual(['P01', 'P02'])
    expect(filtrarPorId(items, ' lab isyte ').map((x) => x.id)).toEqual(['E45-LAB ISYTE'])
    expect(filtrarPorId(items, 'X')).toEqual([])
  })
})
