import { describe, expect, test } from 'vitest'
import { acomodarBloques, type BloqueEntrada, type Carril } from './acomodo.ts'

const b = (id: string, inicio: number, fin: number, carril: Carril = 'completo', dia = 0): BloqueEntrada => ({ id, dia, inicio, fin, carril })
const pos = (r: ReturnType<typeof acomodarBloques>, id: string) => {
  const x = r.find((y) => y.id === id)!
  return [x.izquierda, x.ancho, x.encimado]
}

describe('acomodarBloques', () => {
  test('grupo completo: toda la columna', () => {
    expect(pos(acomodarBloques([b('c', 7, 9)]), 'c')).toEqual([0, 1, false])
  })

  test('subgrupos A y B a la misma hora: media columna cada uno, sin choque', () => {
    const r = acomodarBloques([b('a', 7, 9, 'A'), b('b', 7, 9, 'B')])
    expect(pos(r, 'a')).toEqual([0, 0.5, false])
    expect(pos(r, 'b')).toEqual([0.5, 0.5, false])
  })

  test('un subgrupo solo también va a media columna, en su lado', () => {
    expect(pos(acomodarBloques([b('b', 7, 9, 'B')]), 'b')).toEqual([0.5, 0.5, false])
  })

  test('bloques seguidos no se enciman', () => {
    const r = acomodarBloques([b('x', 7, 9), b('y', 9, 11)])
    expect(pos(r, 'x')).toEqual([0, 1, false])
    expect(pos(r, 'y')).toEqual([0, 1, false])
  })

  test('choque entre dos bloques completos: dos carriles', () => {
    const r = acomodarBloques([b('x', 7, 9), b('y', 8, 10)])
    expect(pos(r, 'x')).toEqual([0, 0.5, true])
    expect(pos(r, 'y')).toEqual([0.5, 0.5, true])
  })

  test('un completo encimado con un subgrupo: se reparten en carriles', () => {
    const r = acomodarBloques([b('c', 7, 9), b('a', 8, 10, 'A')])
    expect(r.every((x) => x.encimado && x.ancho === 0.5)).toBe(true)
  })

  test('tres bloques encimados: tres carriles; uno que empieza al liberarse reusa el carril', () => {
    const r = acomodarBloques([b('x', 7, 10), b('y', 7, 9), b('z', 8, 9), b('w', 9, 10)])
    expect(new Set(r.map((x) => x.ancho))).toEqual(new Set([1 / 3]))
    expect(pos(r, 'w')[0]).toBe(pos(r, 'y')[0])
  })

  test('cada día se acomoda por separado', () => {
    const r = acomodarBloques([b('x', 7, 9, 'completo', 0), b('y', 7, 9, 'completo', 1)])
    expect(r.every((x) => x.ancho === 1 && !x.encimado)).toBe(true)
  })
})
