// Pruebas de los datos generales del proyecto (carrera y periodo).
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { proyectoBase } from '../algoritmo/prueba-util.ts'
import sintetico from '../../datos/sintetico.json' with { type: 'json' }
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import type { Proyecto } from '../modelo/index.ts'
import { crearGrupo } from './grupos.ts'
import {
  cambiarDatosProyecto,
  limpiarHorario,
  plantillaISyTE,
  proyectoEnBlanco,
  proyectoNuevo,
  requisitosParaCorrer,
  resumenLimpiar,
  validarDatosProyecto,
} from './proyecto.ts'

const base = () => structuredClone(sintetico) as unknown as Proyecto
const datos = { carrera: ' ISC ', periodo: '2027-1' }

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

describe('proyecto nuevo', () => {
  test('en blanco: solo la configuración, con carrera y periodo nuevos', () => {
    const b = base()
    const p = proyectoEnBlanco(b, datos)
    expect(p.configuracion).toEqual({ ...b.configuracion, carrera: 'ISC', periodo: '2027-1' })
    for (const k of ['materias', 'grupos', 'asignaciones', 'profesores', 'salones', 'restricciones', 'horario'] as const) expect(p[k]).toEqual([])
    expect(proyectoNuevo(b, datos, 'blanco')).toEqual(p)
  })

  test('plantilla ISyTE: materias, salones y restricciones; sin grupos, profesores ni horario; no comparte objetos con la base', () => {
    const b = base()
    const p = plantillaISyTE(b, datos)
    expect(p.materias).toEqual(b.materias)
    expect(p.salones).toEqual(b.salones)
    expect(p.materias).not.toBe(b.materias)
    expect(p.grupos).toEqual([])
    expect(p.asignaciones).toEqual([])
    expect(p.profesores).toEqual([])
    expect(p.horario).toEqual([])
    expect(p.restricciones.map((r) => r.id)).toEqual(b.restricciones.map((r) => r.id))
    expect(b.restricciones.find((r) => r.id === 'actividades-isyte-matutino')!.aplicaA).toEqual({ tipo: 'grupos', ids: ['931', '941', '961'] })
  })

  test('plantilla: las restricciones por grupos quedan vacías con su turno y un grupo nuevo entra solo a la de su turno', () => {
    const p = plantillaISyTE(base(), datos)
    const mat = p.restricciones.find((r) => r.id === 'actividades-isyte-matutino')!
    const vesp = p.restricciones.find((r) => r.id === 'actividades-isyte-vespertino')!
    expect(mat).toMatchObject({ turno: 'matutino', aplicaA: { tipo: 'grupos', ids: [] } })
    expect(vesp).toMatchObject({ turno: 'vespertino', aplicaA: { tipo: 'grupos', ids: [] } })
    const conGrupo = crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 25 }).proyecto
    expect(conGrupo.restricciones.find((r) => r.id === 'actividades-isyte-matutino')!.aplicaA).toEqual({ tipo: 'grupos', ids: ['931'] })
    expect(conGrupo.restricciones.find((r) => r.id === 'actividades-isyte-vespertino')!.aplicaA).toEqual({ tipo: 'grupos', ids: [] })
  })
})

describe('requisitosParaCorrer', () => {
  const mensajes = (p: Proyecto) => requisitosParaCorrer(p).map((h) => h.mensaje)

  test('en blanco explica qué falta; el sintético no tiene faltas', () => {
    expect(mensajes(proyectoEnBlanco(base(), datos))).toEqual([
      'No hay materias: agrégalas en Mapa curricular.',
      'No hay grupos: crea uno en Grupos y asignaciones.',
      'No hay salones físicos: agrega uno en Salones.',
    ])
    expect(requisitosParaCorrer(base())).toEqual([])
    expect(requisitosParaCorrer(proyectoEnBlanco(base(), datos)).every((h) => h.nivel === 'error')).toBe(true)
  })

  test('plantilla sin grupos, grupo sin asignaciones, sin días y horas al revés', () => {
    const p = plantillaISyTE(base(), datos)
    expect(mensajes(p)).toEqual(['No hay grupos: crea uno en Grupos y asignaciones.'])
    const sinAsignaciones = { ...crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 25 }).proyecto, asignaciones: [] }
    expect(mensajes(sinAsignaciones)).toEqual(['Ningún grupo tiene materias con horas: agrega materias a su semestre en Mapa curricular.'])
    const raro = base()
    raro.configuracion = { ...raro.configuracion, dias: [], horaInicio: 21, horaFin: 7 }
    expect(mensajes(raro)).toEqual(['No hay días activos en la configuración.', 'La hora final (7) debe ser mayor que la inicial (21).'])
  })
})

describe('limpiarHorario', () => {
  test('quita las no fijas, conserva las fijas y lo demás, y no muta', () => {
    const p = base()
    const fija = p.horario.find((c) => c.fija)!
    p.horario.push({ ...fija, id: 'extra', fija: false })
    expect(resumenLimpiar(p)).toEqual({ quitadas: 1, fijas: 1 })
    const limpio = limpiarHorario(p)
    expect(limpio.horario).toEqual([fija])
    expect(limpio.asignaciones).toBe(p.asignaciones)
    expect(p.horario).toHaveLength(2)
    expect(resumenLimpiar(limpio)).toEqual({ quitadas: 0, fijas: 1 })
    // La evaluación no se rompe con el horario limpio: solo faltan horas por cubrir.
    expect(evaluarProyecto(limpio).desglose.horasSinCubrir.cantidad).toBeGreaterThan(0)
  })
})
