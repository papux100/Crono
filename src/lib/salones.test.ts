// Pruebas de la pantalla Salones: editar, agregar, quitar, alternativas para las fijas y el aviso.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { clase, evaluarCon, proyectoBase } from '../algoritmo/prueba-util.ts'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import type { Clase, Proyecto } from '../modelo/index.ts'
import {
  agregarSalon,
  cambiarSalon,
  eleccionesIniciales,
  eleccionesInvalidas,
  quitarSalon,
  restablecerSalon,
  resumenAvisoSalon,
  resumenQuitarSalon,
  salonesAlternativos,
  validarCapacidad,
  violacionesDelSalon,
} from './salones.ts'

const ids = (salones: { id: string }[]) => salones.map((s) => s.id)

describe('editar y agregar', () => {
  test('validarCapacidad: entero de 1 o más', () => {
    expect(validarCapacidad('30')).toBe(30)
    expect(validarCapacidad('1')).toBe(1)
    for (const malo of ['', ' ', '0', '-3', '1.5', 'abc']) expect(validarCapacidad(malo)).toBeNull()
  })

  test('cambiar la capacidad quita capacidadPorConfirmar; otros cambios la conservan; no muta', () => {
    const base = proyectoBase()
    base.salones[0].capacidadPorConfirmar = true
    const copia = structuredClone(base)
    expect(cambiarSalon(base, 'AULA', { edificio: 'E1' }).salones[0].capacidadPorConfirmar).toBe(true)
    const p = cambiarSalon(base, 'AULA', { capacidad: 30 })
    expect(p.salones[0]).toEqual({ ...copia.salones[0], capacidad: 30, capacidadPorConfirmar: undefined })
    expect('capacidadPorConfirmar' in p.salones[0]).toBe(false)
    expect(base).toEqual(copia)
  })

  test('restablecer regresa los datos de la copia', () => {
    const base = proyectoBase()
    const p = cambiarSalon(base, 'LAB', { capacidad: 5, ocupado: [['lun', 7]], computadoras: false })
    expect(restablecerSalon(p, base.salones[2]).salones[2]).toEqual(base.salones[2])
  })

  test('agregar: aula con proyector, sin computadoras ni edificio, libre', () => {
    const p = agregarSalon(proyectoBase(), 'E45-302', 30)
    expect(p.salones.at(-1)).toEqual({ id: 'E45-302', edificio: '', tipo: 'aula', capacidad: 30, computadoras: false, proyector: true, ocupado: [] })
  })
})

describe('aviso del salón', () => {
  test('capacidad y ocupado, del salón y sin las reglas excluidas', () => {
    const r = evaluarCon([
      clase({ id: 'x', grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'CHICO' }),
      clase({ id: 'y', grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 9, duracion: 1, salon: 'OCUPADO' }),
    ])
    expect(resumenAvisoSalon(violacionesDelSalon(r, 'CHICO'))).toEqual([{ regla: 'capacidad', horas: 2, clases: 1 }])
    expect(resumenAvisoSalon(violacionesDelSalon(r, 'OCUPADO'))).toEqual([{ regla: 'salonOcupado', horas: 1, clases: 1 }])
    expect(violacionesDelSalon(r, 'CHICO', ['capacidad'])).toEqual([])
    expect(violacionesDelSalon(r, 'AULA')).toEqual([])
  })
})

describe('quitar salón', () => {
  const conClases = (): Proyecto => {
    const p = proyectoBase()
    p.horario = [
      clase({ id: 'f1', grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, fija: true }),
      clase({ id: 'f2', grupo: '932', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, fija: true }),
      clase({ id: 'n1', grupo: '931', materia: 'tres', componente: 'HC', dia: 'mar', hora: 7, duracion: 2 }),
      clase({ id: 'otra', grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 8, duracion: 2, salon: 'AULA2' }),
      clase({ id: 'v', grupo: '931', materia: 'cinco', componente: 'HC', dia: 'lun', hora: 21, duracion: 2, salon: 'Virtual', fija: true }),
    ]
    p.grupos[0].salonPreferido = 'AULA'
    return p
  }
  const fija = (p: Proyecto, id: string) => p.horario.find((c) => c.id === id) as Clase

  test('resumen: no fijas, fijas, grupos y restricciones', () => {
    const r = resumenQuitarSalon(conClases(), 'AULA')
    expect(r.noFijas.map((c) => c.id)).toEqual(['n1'])
    expect(r.fijas.map((c) => c.id)).toEqual(['f1', 'f2'])
    expect(r.grupos).toEqual(['931'])
    expect(resumenQuitarSalon(conClases(), 'LAB').restricciones.map((x) => x.id)).toEqual(['sal'])
  })

  test('alternativas: cumplen capacidad y equipo y están libres a esa hora; solo físicos dentro del horario', () => {
    const p = conClases()
    // AULA2 tiene otra clase a esa hora; CHICO no cabe; SINPROY no tiene proyector; OCUPADO solo está ocupado a las 9.
    expect(ids(salonesAlternativos(p, fija(p, 'f1'), 'AULA'))).toEqual(['LAB', 'OCUPADO'])
    // A las 8 a 10, OCUPADO choca con su casilla de las 9.
    const tarde = { ...fija(p, 'f1'), hora: 8 }
    expect(ids(salonesAlternativos(p, tarde, 'AULA'))).not.toContain('OCUPADO')
  })

  test('alternativas: respeta las elecciones de otras fijas del mismo salón', () => {
    const p = conClases()
    expect(ids(salonesAlternativos(p, fija(p, 'f2'), 'AULA', { f1: 'LAB' }))).toEqual(['OCUPADO'])
    expect(ids(salonesAlternativos(p, fija(p, 'f2'), 'AULA', { f1: null }))).toEqual(['LAB', 'OCUPADO'])
  })

  test('elecciones iniciales en orden, sin chocar entre sí, y las inválidas', () => {
    const p = conClases()
    expect(eleccionesIniciales(p, 'AULA')).toEqual({ f1: 'LAB', f2: 'OCUPADO' })
    expect(eleccionesIniciales(p, 'Virtual')).toEqual({ v: null })
    expect(eleccionesInvalidas(p, 'AULA', { f1: 'LAB', f2: 'OCUPADO' })).toEqual([])
    expect(eleccionesInvalidas(p, 'AULA', { f1: 'LAB', f2: 'LAB' })).toEqual(['f1', 'f2'])
    expect(eleccionesInvalidas(p, 'AULA', { f1: 'AULA2', f2: null })).toEqual(['f1'])
  })

  test('alternativas: restricción obligatoria por salón', () => {
    const p = conClases()
    const viernes = { ...fija(p, 'f1'), dia: 'vie' as const, hora: 19, duracion: 1 }
    expect(ids(salonesAlternativos(p, viernes, 'AULA'))).not.toContain('LAB')
  })

  test('alternativas: fuera del horario solo virtuales; sin otro virtual no hay opción', () => {
    const p = conClases()
    expect(salonesAlternativos(p, fija(p, 'v'), 'Virtual')).toEqual([])
    p.salones.push({ ...p.salones.find((s) => s.id === 'Virtual')!, id: 'Virtual2' })
    expect(ids(salonesAlternativos(p, fija(p, 'v'), 'Virtual'))).toEqual(['Virtual2'])
  })

  test('quitar: fijas reubicadas o quitadas, no fijas quitadas, sin referencias; no muta', () => {
    const base = conClases()
    const copia = structuredClone(base)
    const p = quitarSalon(base, 'AULA', { f1: 'LAB', f2: null })
    expect(base).toEqual(copia)
    expect(ids(p.salones)).not.toContain('AULA')
    expect(p.horario.map((c) => c.id)).toEqual(['f1', 'otra', 'v'])
    expect(p.horario[0]).toEqual({ ...base.horario[0], salon: 'LAB' })
    expect(p.grupos[0].salonPreferido).toBeUndefined()
    expect('salonPreferido' in p.grupos[0]).toBe(false)
    expect(JSON.stringify(p)).not.toContain('"AULA"')
  })

  test('una fija sin elección sale del horario', () => {
    expect(quitarSalon(conClases(), 'AULA').horario.map((c) => c.id)).toEqual(['otra', 'v'])
  })

  test('restricción por salones: la lista vacía se conserva y no aplica a nadie', () => {
    const base = conClases()
    // Una clase a la hora de la restricción (vie 19 a 20) en otro salón: con la lista vacía no se marca.
    base.horario.push(clase({ id: 'vie', grupo: '931', materia: 'tres', componente: 'HC', dia: 'vie', hora: 19, duracion: 1, salon: 'AULA2' }))
    const p = quitarSalon(base, 'LAB')
    expect(p.restricciones.find((r) => r.id === 'sal')?.aplicaA).toEqual({ tipo: 'salones', ids: [] })
    expect(evaluarProyecto(p, { detalle: true }).desglose.restriccionObligatoria.cantidad).toBe(0)
    const todos = structuredClone(p)
    todos.restricciones.find((r) => r.id === 'sal')!.aplicaA = { tipo: 'todos' }
    expect(evaluarProyecto(todos, { detalle: true }).desglose.restriccionObligatoria.cantidad).toBe(1)
  })
})
