// Pruebas de fijar y desfijar clases, y de que el algoritmo respeta las fijas al volver a ejecutar.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import { ejecutar } from '../algoritmo/memetico.ts'
import type { Clase, Proyecto } from '../modelo/index.ts'
import datosSintetico from '../../datos/sintetico.json'
import { avisoAlDesfijar, clasesDelGrupo, desfijadasFueraDeHorario, fijarClases, textoAvisoDesfijar, textoDesfijadaFuera } from './fijas.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const VIRTUAL = '931-metodologia-investigacion-HT-1'
const CORTA = { poblacion: 6, generaciones: 3, tipo: 'genetico' as const }
const lugar = (c: Clase) => `${c.dia} ${c.hora} ${c.duracion} ${c.salon}`

/** El sintético con el horario de una corrida corta. */
function conHorario(): Proyecto {
  const p = sintetico()
  return { ...p, horario: ejecutar(p, { parametros: { ...CORTA, semilla: 1 } }).horario }
}

describe('fijarClases', () => {
  test('fija y desfija solo esas clases; no muta', () => {
    const base = conHorario()
    const copia = structuredClone(base)
    const ids = base.horario.filter((c) => c.grupo === '941').map((c) => c.id)
    const p = fijarClases(base, ids, true)
    expect(base).toEqual(copia)
    expect(p.horario.filter((c) => c.fija).map((c) => c.id).sort()).toEqual([VIRTUAL, ...ids].sort())
    expect(fijarClases(p, ids, false).horario.filter((c) => c.fija).map((c) => c.id)).toEqual([VIRTUAL])
    // Las que no cambian conservan el mismo objeto.
    expect(p.horario.find((c) => c.id === VIRTUAL)).toBe(base.horario.find((c) => c.id === VIRTUAL))
  })

  test('clasesDelGrupo: las que cambiarían', () => {
    const p = conHorario()
    expect(clasesDelGrupo(p, '931', false).map((c) => c.id)).toEqual([VIRTUAL])
    expect(clasesDelGrupo(p, '931', true).every((c) => c.grupo === '931' && !c.fija)).toBe(true)
  })
})

describe('avisoAlDesfijar', () => {
  test('virtual y fuera del horario, virtual dentro, física fuera y física dentro', () => {
    const p = sintetico()
    const v = p.horario[0]
    expect(avisoAlDesfijar(p, v)).toEqual({ virtual: true, fueraDeHorario: true })
    expect(avisoAlDesfijar(p, { ...v, hora: 9 })).toEqual({ virtual: true, fueraDeHorario: false })
    expect(avisoAlDesfijar(p, { ...v, salon: 'E45-301' })).toEqual({ virtual: false, fueraDeHorario: true })
    expect(avisoAlDesfijar(p, { ...v, salon: 'E45-301', hora: 9 })).toBeNull()
  })

  test('texto según el caso', () => {
    expect(textoAvisoDesfijar({ virtual: true, fueraDeHorario: true })).toBe(
      'Al volver a ejecutar, el algoritmo la pondrá en un salón físico dentro del horario y dejará de ser en línea. Mientras no ejecutes, la evaluación la marca fuera de horario.',
    )
    expect(textoAvisoDesfijar({ virtual: true, fueraDeHorario: false })).toBe('Al volver a ejecutar, el algoritmo la pondrá en un salón físico y dejará de ser en línea.')
    expect(textoAvisoDesfijar({ virtual: false, fueraDeHorario: true })).toBe('Al volver a ejecutar, el algoritmo la pondrá dentro del horario.')
  })

  test('desfijada, la clase virtual de 21 a 23 cuenta fuera de horario en la evaluación', () => {
    const p = sintetico()
    expect(evaluarProyecto(p).desglose.fueraDeHorario.cantidad).toBe(0)
    expect(evaluarProyecto(fijarClases(p, [VIRTUAL], false)).desglose.fueraDeHorario.cantidad).toBe(2)
  })
})

describe('desfijadasFueraDeHorario', () => {
  test('solo las no fijas fuera del horario: aparece al desfijar y se va al fijar o al ejecutar', () => {
    const p = sintetico()
    expect(desfijadasFueraDeHorario(p)).toEqual([])
    const desfijada = fijarClases(p, [VIRTUAL], false)
    expect(desfijadasFueraDeHorario(desfijada).map((c) => c.id)).toEqual([VIRTUAL])
    expect(desfijadasFueraDeHorario(fijarClases(desfijada, [VIRTUAL], true))).toEqual([])
    const ejecutado = { ...desfijada, horario: ejecutar(desfijada, { parametros: { ...CORTA, semilla: 1 } }).horario }
    expect(desfijadasFueraDeHorario(ejecutado)).toEqual([])
  })

  test('una no fija en salón virtual dentro del horario no cuenta', () => {
    const p = sintetico()
    p.horario[0] = { ...p.horario[0], fija: false, hora: 9 }
    expect(desfijadasFueraDeHorario(p)).toEqual([])
  })

  test('mensaje', () => {
    expect(textoDesfijadaFuera('931 · X T')).toBe('931 · X T está desfijada y fuera del horario; ejecuta para reacomodarla.')
  })
})

describe('el algoritmo y las fijas', () => {
  test('con respetarFijas, las fijas del 931 no se mueven al volver a ejecutar', () => {
    const base = conHorario()
    const ids = clasesDelGrupo(base, '931', true).map((c) => c.id)
    const p = fijarClases(base, ids, true)
    const antes = new Map(p.horario.filter((c) => c.fija).map((c) => [c.id, c]))
    expect(antes.size).toBe(ids.length + 1)
    const despues = ejecutar(p, { parametros: { ...CORTA, semilla: 2, respetarFijas: true } }).horario
    for (const [id, c] of antes) {
      const d = despues.find((x) => x.id === id)
      expect(d && lugar(d)).toBe(lugar(c))
      expect(d?.fija).toBe(true)
    }
    // El 931 no tiene clases de más: todas sus horas ya estaban cubiertas por las fijas.
    expect(despues.filter((c) => c.grupo === '931')).toHaveLength(antes.size)
  })

  test('desfijada, la clase virtual del 931 queda en un salón físico dentro del horario', () => {
    const p = fijarClases(sintetico(), [VIRTUAL], false)
    const { horario } = ejecutar(p, { parametros: { ...CORTA, semilla: 1 } })
    const clases = horario.filter((c) => c.grupo === '931' && c.materia === 'metodologia-investigacion' && c.componente === 'HT')
    expect(clases.length).toBeGreaterThan(0)
    expect(clases.reduce((s, c) => s + c.duracion, 0)).toBe(2)
    for (const c of clases) {
      expect(c.salon).not.toBe('Virtual')
      expect(c.fija).toBe(false)
      expect(c.hora).toBeGreaterThanOrEqual(7)
      expect(c.hora + c.duracion).toBeLessThanOrEqual(21)
    }
  })
})
