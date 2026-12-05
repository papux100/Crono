// Pruebas de la pantalla Restricciones: validación, agregar, editar (a todos o a grupos elegidos, con el
// turno automático), guardar sin cambios, quitar y el efecto en la aptitud.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import type { Clase, Proyecto, Restriccion } from '../modelo/index.ts'
import { cambiosDesdeAbrir } from './cambios.ts'
import { crearGrupo } from './grupos.ts'
import {
  agregarRestriccion,
  borradorDe,
  borradorSinCambios,
  borradorVacio,
  clasificar,
  datosDeBorrador,
  editarRestriccion,
  gruposDelAtajo,
  guardarBorrador,
  quitarRestriccion,
  textoAplicaA,
  turnoComun,
  validarRestriccion,
  type BorradorRestriccion,
  type DatosRestriccion,
} from './restricciones.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const config = { dias: ['lun', 'mar', 'mie', 'jue', 'vie'] as Proyecto['configuracion']['dias'], horaInicio: 7, horaFin: 21 }
const junta: DatosRestriccion = { nombre: 'Junta de academia', dias: ['vie'], desde: 12, hasta: 14, tipo: 'obligatoria', aplicaA: { tipo: 'todos' } }
const porProfesores: Restriccion = { id: 'p', nombre: 'Consejo', dias: ['lun'], desde: 7, hasta: 8, tipo: 'obligatoria', aplicaA: { tipo: 'profesores', ids: ['P03'] } }
const MATUTINA = 'actividades-isyte-matutino'
const por = (p: Proyecto, id: string) => p.restricciones.find((r) => r.id === id)!

/** Una clase del sintético movida a un grupo, día y hora. */
const claseEn = (p: Proyecto, grupo: string, dia: Clase['dia'], hora: number): Clase => ({ ...p.horario[0], id: `x-${grupo}`, grupo, dia, hora, duracion: 1 })
const bloqueadas = (p: Proyecto) => evaluarProyecto(p).desglose.restriccionObligatoria.cantidad

describe('validación', () => {
  test('nombre, días, desde < hasta, dentro del horario y al menos un grupo', () => {
    const b = borradorDe(junta, [])
    expect(validarRestriccion(b, config)).toEqual({})
    expect(validarRestriccion({ ...b, nombre: '  ' }, config).nombre).toBeDefined()
    expect(validarRestriccion({ ...b, dias: [] }, config).dias).toBeDefined()
    expect(validarRestriccion({ ...b, dias: ['sab'] }, config).dias).toBeDefined()
    expect(validarRestriccion({ ...b, desde: '14', hasta: '14' }, config).horas).toBe('Desde debe ser menor que hasta.')
    expect(validarRestriccion({ ...b, desde: '6', hasta: '8' }, config).horas).toBe('Las horas van de 7 a 21.')
    expect(validarRestriccion({ ...b, desde: '20', hasta: '22' }, config).horas).toBe('Las horas van de 7 a 21.')
    expect(validarRestriccion({ ...b, desde: '20', hasta: '21' }, config)).toEqual({})
    expect(validarRestriccion({ ...b, desde: '7.5' }, config).horas).toBe('Desde y hasta son horas enteras.')
    expect(validarRestriccion({ ...b, hasta: '' }, config).horas).toBe('Desde y hasta son horas enteras.')
    // Grupos elegidos sin ninguno marcado.
    expect(validarRestriccion({ ...b, alcance: 'grupos', grupos: [] }, config).grupos).toBe('Marca al menos un grupo.')
    expect(validarRestriccion({ ...b, alcance: 'grupos', grupos: ['931'] }, config)).toEqual({})
    expect(datosDeBorrador({ ...b, alcance: 'grupos', grupos: [] }, config, [])).toBeNull()
  })

  test('datosDeBorrador: nombre sin espacios, horas como número, días en el orden de la configuración', () => {
    const b: BorradorRestriccion = { ...borradorVacio(config), nombre: ' Junta ', dias: ['vie', 'lun'], desde: '12', hasta: '14', tipo: 'preferente' }
    expect(datosDeBorrador(b, config, [])).toEqual({ nombre: 'Junta', dias: ['lun', 'vie'], desde: 12, hasta: 14, tipo: 'preferente', aplicaA: { tipo: 'todos' } })
    expect(datosDeBorrador({ ...b, nombre: '' }, config, [])).toBeNull()
    expect(borradorVacio(config)).toEqual({ nombre: '', dias: ['lun'], desde: '7', hasta: '8', tipo: 'obligatoria', alcance: 'todos', grupos: [], automatico: false })
  })
})

describe('grupos elegidos y turno automático', () => {
  test('atajos y turno común', () => {
    const { grupos } = sintetico()
    expect(gruposDelAtajo(grupos, 'matutinos')).toEqual(['931', '941', '961'])
    expect(gruposDelAtajo(grupos, 'vespertinos')).toEqual(['932', '952', '972', '982'])
    expect(gruposDelAtajo(grupos, 'todos')).toEqual(grupos.map((g) => g.id))
    expect(gruposDelAtajo(grupos, 'ninguno')).toEqual([])
    expect(turnoComun(['931', '961'], grupos)).toBe('matutino')
    expect(turnoComun(['931', '932'], grupos)).toBeUndefined()
    expect(turnoComun([], grupos)).toBeUndefined()
  })

  test('las de Actividades ISyTE del sintético abren con sus grupos y la casilla automática marcada (se deduce)', () => {
    const p = sintetico()
    expect(borradorDe(por(p, MATUTINA), p.grupos)).toMatchObject({ alcance: 'grupos', grupos: ['931', '941', '961'], automatico: true })
    expect(borradorDe(por(p, 'hora-universitaria-1'), p.grupos)).toMatchObject({ alcance: 'todos', grupos: [], automatico: false })
    expect(borradorDe({ ...por(p, MATUTINA), turno: null }, p.grupos).automatico).toBe(false)
  })

  test('el turno se guarda con la casilla marcada, null sin marcar y se quita con turnos distintos', () => {
    const p = sintetico()
    const b = { ...borradorDe(junta, p.grupos), alcance: 'grupos' as const, grupos: gruposDelAtajo(p.grupos, 'matutinos') }
    expect(datosDeBorrador({ ...b, automatico: true }, config, p.grupos)).toMatchObject({ aplicaA: { tipo: 'grupos', ids: ['931', '941', '961'] }, turno: 'matutino' })
    expect(datosDeBorrador({ ...b, automatico: false }, config, p.grupos)!.turno).toBeNull()
    const mezcla = datosDeBorrador({ ...b, grupos: ['932', '931'], automatico: true }, config, p.grupos)!
    expect(mezcla.aplicaA).toEqual({ tipo: 'grupos', ids: ['931', '932'] })
    expect('turno' in mezcla).toBe(false)
    // Al editar, sin turno en los datos el campo se quita.
    const conTurno = editarRestriccion(p, MATUTINA, { ...junta, aplicaA: { tipo: 'grupos', ids: ['931'] }, turno: 'matutino' })
    expect(por(conTurno, MATUTINA).turno).toBe('matutino')
    expect('turno' in por(editarRestriccion(conTurno, MATUTINA, mezcla), MATUTINA)).toBe(false)
  })

  test('un grupo nuevo matutino entra solo con la casilla marcada; con null no entra', () => {
    const p = sintetico()
    const b = { ...borradorDe(por(p, MATUTINA), p.grupos) }
    const marcada = guardarBorrador(p, MATUTINA, { ...b, nombre: 'Actividades ISyTE matutinas' })
    expect(por(marcada, MATUTINA).turno).toBe('matutino')
    expect(por(crearGrupo(marcada, { semestre: 3, turno: 'matutino', alumnos: 25 }).proyecto, MATUTINA).aplicaA).toEqual({ tipo: 'grupos', ids: ['931', '941', '961', '931-2'] })
    expect(por(crearGrupo(marcada, { semestre: 3, turno: 'vespertino', alumnos: 25 }).proyecto, MATUTINA).aplicaA).toEqual({ tipo: 'grupos', ids: ['931', '941', '961'] })
    const apagada = guardarBorrador(p, MATUTINA, { ...b, automatico: false })
    expect(por(apagada, MATUTINA).turno).toBeNull()
    expect(por(crearGrupo(apagada, { semestre: 3, turno: 'matutino', alumnos: 25 }).proyecto, MATUTINA).aplicaA).toEqual({ tipo: 'grupos', ids: ['931', '941', '961'] })
  })

  test('editar a grupos elegidos: la aptitud bloquea solo a esos grupos', () => {
    const p = sintetico()
    const b = { ...borradorDe(junta, p.grupos), alcance: 'grupos' as const, grupos: ['932'] }
    const { proyecto: q, id } = agregarRestriccion(p, junta)
    const r = guardarBorrador(q, id, b)
    expect(por(r, id).aplicaA).toEqual({ tipo: 'grupos', ids: ['932'] })
    expect(bloqueadas({ ...r, horario: [claseEn(r, '932', 'vie', 12)] })).toBe(1)
    expect(bloqueadas({ ...r, horario: [claseEn(r, '931', 'vie', 12)] })).toBe(0)
    // Y de grupos elegidos a todos: el 932 queda bloqueado el jueves de 10 a 11.
    const todos = guardarBorrador(p, MATUTINA, { ...borradorDe(por(p, MATUTINA), p.grupos), alcance: 'todos' })
    expect(por(todos, MATUTINA).aplicaA).toEqual({ tipo: 'todos' })
    expect('turno' in por(todos, MATUTINA)).toBe(false)
    expect(bloqueadas({ ...p, horario: [claseEn(p, '932', 'jue', 10)] })).toBe(0)
    expect(bloqueadas({ ...todos, horario: [claseEn(todos, '932', 'jue', 10)] })).toBe(1)
  })

  test('guardar sin cambios no escribe nada (ni el turno que se deducía) y no marca "(modificado)"', () => {
    const p = sintetico()
    const b = borradorDe(por(p, MATUTINA), p.grupos)
    expect(borradorSinCambios(por(p, MATUTINA), b, p.grupos)).toBe(true)
    expect(guardarBorrador(p, MATUTINA, b)).toBe(p)
    // Espacios en el nombre, días en otro orden y grupos en otro orden tampoco son cambio.
    const igual = { ...b, nombre: ` ${b.nombre} `, grupos: [...b.grupos].reverse() }
    expect(guardarBorrador(p, MATUTINA, igual)).toBe(p)
    expect(cambiosDesdeAbrir(guardarBorrador(p, MATUTINA, igual), sintetico())).toEqual([])
    // Desmarcar la casilla sí es cambio: escribe turno null.
    const apagada = guardarBorrador(p, MATUTINA, { ...b, automatico: false })
    expect(apagada).not.toBe(p)
    expect(cambiosDesdeAbrir(apagada, sintetico())).toContain('las restricciones')
  })
})

describe('agregar, quitar y clasificar', () => {
  test('clasificar y textoAplicaA', () => {
    const p = sintetico()
    expect(clasificar(por(p, 'hora-universitaria-1'))).toBe('editable')
    expect(clasificar(por(p, MATUTINA))).toBe('editable')
    expect(textoAplicaA(por(p, MATUTINA))).toBe('grupos 931, 941, 961')
    expect(textoAplicaA(por(p, 'hora-universitaria-1'))).toBe('todos los grupos')
    expect(clasificar(porProfesores)).toBe('soloLectura')
    expect(clasificar({ ...porProfesores, aplicaA: { tipo: 'semestres', ids: [3] } })).toBe('soloLectura')
    expect(textoAplicaA(porProfesores)).toBe('profesores P03')
    expect(textoAplicaA({ ...porProfesores, aplicaA: { tipo: 'grupos', ids: [] } })).toBe('ningún grupo')
    expect(textoAplicaA({ ...porProfesores, aplicaA: { tipo: 'semestres', ids: [3, 4] } })).toBe('semestres 3.º, 4.º')
  })

  test('agregar: id del nombre único; no muta', () => {
    const p = sintetico()
    const antes = JSON.stringify(p)
    const r1 = agregarRestriccion(p, junta)
    expect(r1.id).toBe('junta-de-academia')
    expect(r1.proyecto.restricciones.at(-1)).toEqual({ id: 'junta-de-academia', ...junta })
    expect(agregarRestriccion(r1.proyecto, junta).id).toBe('junta-de-academia-2')
    expect(JSON.stringify(p)).toBe(antes)
  })

  test('la restricción nueva para todos bloquea a todos los grupos en la aptitud', () => {
    const p = sintetico()
    const conClase: Proyecto = { ...p, horario: [{ ...p.horario[0], dia: 'vie', hora: 12, duracion: 2 } as Clase] }
    expect(bloqueadas(agregarRestriccion(conClase, junta).proyecto) - bloqueadas(conClase)).toBe(2)
  })

  test('editar y quitar respetan las de solo lectura', () => {
    const p = { ...sintetico(), restricciones: [...sintetico().restricciones, porProfesores] }
    const editado = editarRestriccion(p, 'hora-universitaria-1', { ...junta, nombre: 'Hora universitaria' })
    expect(por(editado, 'hora-universitaria-1')).toMatchObject({ dias: ['vie'], desde: 12, aplicaA: { tipo: 'todos' } })
    expect(editarRestriccion(p, 'p', junta).restricciones).toEqual(p.restricciones)
    expect(guardarBorrador(p, 'p', borradorDe(junta, p.grupos))).toBe(p)
    expect(quitarRestriccion(p, 'hora-universitaria-1').restricciones.some((r) => r.id === 'hora-universitaria-1')).toBe(false)
    expect(quitarRestriccion(p, MATUTINA).restricciones.some((r) => r.id === MATUTINA)).toBe(false)
    expect(quitarRestriccion(p, 'p').restricciones).toEqual(p.restricciones)
  })
})
