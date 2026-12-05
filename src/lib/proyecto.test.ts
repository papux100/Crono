// Pruebas de los datos generales del proyecto (carrera y periodo).
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { proyectoBase } from '../algoritmo/prueba-util.ts'
import { cambiarDatosProyecto, validarDatosProyecto } from './proyecto.ts'

describe('carrera y periodo', () => {
  test('validarDatosProyecto: no vacíos', () => {
    expect(validarDatosProyecto({ carrera: 'ISyTE', periodo: '2027-1' })).toEqual({})
    expect(Object.keys(validarDatosProyecto({ carrera: '  ', periodo: '' }))).toEqual(['carrera', 'periodo'])
  })

  test('cambiarDatosProyecto quita espacios de los extremos, no muta y no cambia nada si alguno es vacío', () => {
    const p = proyectoBase()
    const nuevo = cambiarDatosProyecto(p, { carrera: ' ISC ', periodo: '2027-1 ' })
    expect(nuevo.configuracion.carrera).toBe('ISC')
    expect(nuevo.configuracion.periodo).toBe('2027-1')
    expect(nuevo.configuracion.dias).toEqual(p.configuracion.dias)
    expect(p.configuracion.carrera).not.toBe('ISC')
    expect(cambiarDatosProyecto(p, { carrera: '', periodo: '2027-1' })).toBe(p)
  })
})
