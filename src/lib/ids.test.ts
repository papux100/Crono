// Pruebas de ids únicos.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { clase, proyectoBase } from '../algoritmo/prueba-util.ts'
import { revisarIds, validarIdNuevo } from './ids.ts'

describe('validarIdNuevo', () => {
  test('acepta un id nuevo', () => {
    expect(validarIdNuevo('E45-302', ['E45-301'])).toBeNull()
  })

  test('rechaza vacío, espacios al inicio o al final y repetidos sin distinguir mayúsculas', () => {
    expect(validarIdNuevo('', [])).toBe('Escribe un id.')
    expect(validarIdNuevo('   ', [])).toBe('Escribe un id.')
    expect(validarIdNuevo(' E1', [])).toMatch(/espacios/)
    expect(validarIdNuevo('E1 ', [])).toMatch(/espacios/)
    expect(validarIdNuevo('E45-301', ['E45-301'])).toBe('Ya existe E45-301.')
    expect(validarIdNuevo('e45-301', ['E45-301'])).toBe('Ya existe E45-301.')
  })
})

describe('revisarIds', () => {
  test('sin repetidos, nada', () => {
    expect(revisarIds(proyectoBase())).toEqual([])
  })

  test('un error por id repetido en cada sección', () => {
    const p = proyectoBase()
    p.salones.push({ ...p.salones[0] })
    p.salones.push({ ...p.salones[0] })
    p.profesores.push({ ...p.profesores[0] })
    const c = clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 })
    p.horario = [c, { ...c }]
    const hallazgos = revisarIds(p)
    expect(hallazgos.map((h) => h.mensaje)).toEqual([
      'Hay 2 profesores con el id "P01": cada id debe ser único.',
      'Hay 3 salones con el id "AULA": cada id debe ser único.',
      `Hay 2 clases del horario con el id "${c.id}": cada id debe ser único.`,
    ])
    expect(hallazgos.every((h) => h.nivel === 'error' && h.regla === 'idRepetido')).toBe(true)
  })

  test('ids que solo difieren en mayúsculas no son repetidos (la aptitud los distingue)', () => {
    const p = proyectoBase()
    p.salones.push({ ...p.salones[0], id: 'aula' })
    expect(revisarIds(p)).toEqual([])
  })
})
