// Pruebas de la pantalla Restricciones: validación, agregar, editar, quitar, aplicar a todos y el
// efecto en la aptitud y la validación previa.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import type { Clase, Proyecto, Restriccion } from '../modelo/index.ts'
import {
  agregarRestriccion,
  aplicarATodos,
  borradorDe,
  borradorVacio,
  clasificar,
  datosDeBorrador,
  editarRestriccion,
  quitarRestriccion,
  textoAplicaA,
  validarRestriccion,
  type DatosRestriccion,
} from './restricciones.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const config = { dias: ['lun', 'mar', 'mie', 'jue', 'vie'] as Proyecto['configuracion']['dias'], horaInicio: 7, horaFin: 21 }
const junta: DatosRestriccion = { nombre: 'Junta de academia', dias: ['vie'], desde: 12, hasta: 14, tipo: 'obligatoria' }
const porProfesores: Restriccion = { id: 'p', nombre: 'Consejo', dias: ['lun'], desde: 7, hasta: 8, tipo: 'obligatoria', aplicaA: { tipo: 'profesores', ids: ['P03'] } }

describe('validación', () => {
  test('nombre, días, desde < hasta y dentro del horario', () => {
    const b = borradorDe(junta)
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
  })

  test('datosDeBorrador: nombre sin espacios, horas como número y días en el orden de la configuración', () => {
    expect(datosDeBorrador({ nombre: ' Junta ', dias: ['vie', 'lun'], desde: '12', hasta: '14', tipo: 'preferente' }, config)).toEqual({
      nombre: 'Junta',
      dias: ['lun', 'vie'],
      desde: 12,
      hasta: 14,
      tipo: 'preferente',
    })
    expect(datosDeBorrador({ ...borradorDe(junta), nombre: '' }, config)).toBeNull()
    expect(borradorVacio(config)).toEqual({ nombre: '', dias: ['lun'], desde: '7', hasta: '8', tipo: 'obligatoria' })
  })
})

describe('agregar, editar, quitar y aplicar a todos', () => {
  test('clasificar y textoAplicaA con las del sintético', () => {
    const p = sintetico()
    const por = (id: string) => p.restricciones.find((r) => r.id === id)!
    expect(clasificar(por('hora-universitaria-1'))).toBe('editable')
    expect(clasificar(por('actividades-isyte-matutino'))).toBe('porGrupos')
    expect(textoAplicaA(por('actividades-isyte-matutino'))).toBe('grupos 931, 941, 961')
    expect(textoAplicaA(por('hora-universitaria-1'))).toBe('todos los grupos')
    expect(clasificar(porProfesores)).toBe('soloLectura')
    expect(textoAplicaA(porProfesores)).toBe('profesores P03')
    expect(textoAplicaA({ ...porProfesores, aplicaA: { tipo: 'grupos', ids: [] } })).toBe('ningún grupo')
    expect(textoAplicaA({ ...porProfesores, aplicaA: { tipo: 'semestres', ids: [3, 4] } })).toBe('semestres 3.º, 4.º')
  })

  test('agregar: para todos, id del nombre único; no muta', () => {
    const p = sintetico()
    const antes = JSON.stringify(p)
    const r1 = agregarRestriccion(p, junta)
    expect(r1.id).toBe('junta-de-academia')
    expect(r1.proyecto.restricciones.at(-1)).toEqual({ id: 'junta-de-academia', ...junta, aplicaA: { tipo: 'todos' } })
    expect(agregarRestriccion(r1.proyecto, junta).id).toBe('junta-de-academia-2')
    expect(JSON.stringify(p)).toBe(antes)
  })

  test('la restricción nueva bloquea a todos los grupos en la aptitud', () => {
    const p = sintetico()
    const clase = p.horario[0]
    const conClase: Proyecto = { ...p, horario: [{ ...clase, dia: 'vie', hora: 12, duracion: 2 } as Clase] }
    const antes = evaluarProyecto(conClase).desglose.restriccionObligatoria.cantidad
    const despues = evaluarProyecto(agregarRestriccion(conClase, junta).proyecto).desglose.restriccionObligatoria.cantidad
    expect(despues - antes).toBe(2)
  })

  test('editar conserva el id y solo toca las de todos; quitar respeta las de solo lectura', () => {
    const p = { ...sintetico(), restricciones: [...sintetico().restricciones, porProfesores] }
    const editado = editarRestriccion(p, 'hora-universitaria-1', { ...junta, nombre: 'Hora universitaria' })
    expect(editado.restricciones.find((r) => r.id === 'hora-universitaria-1')).toMatchObject({ dias: ['vie'], desde: 12, aplicaA: { tipo: 'todos' } })
    expect(editarRestriccion(p, 'actividades-isyte-matutino', junta).restricciones).toEqual(p.restricciones)
    expect(quitarRestriccion(p, 'hora-universitaria-1').restricciones.some((r) => r.id === 'hora-universitaria-1')).toBe(false)
    expect(quitarRestriccion(p, 'actividades-isyte-matutino').restricciones.some((r) => r.id === 'actividades-isyte-matutino')).toBe(false)
    expect(quitarRestriccion(p, 'p').restricciones).toEqual(p.restricciones)
  })

  test('aplicar a todos: la de grupos pasa a todos y pierde el turno; las demás no cambian', () => {
    const p = sintetico()
    const conTurno = { ...p, restricciones: p.restricciones.map((r) => (r.id === 'actividades-isyte-matutino' ? { ...r, turno: 'matutino' as const } : r)) }
    const r = aplicarATodos(conTurno, 'actividades-isyte-matutino').restricciones.find((x) => x.id === 'actividades-isyte-matutino')!
    expect(r.aplicaA).toEqual({ tipo: 'todos' })
    expect('turno' in r).toBe(false)
    expect(aplicarATodos(p, 'hora-universitaria-1')).toEqual(p)
    // El 932 (vespertino) también queda bloqueado el jueves de 10 a 11.
    const clase932 = p.horario[0]
    const enJueves: Proyecto = { ...p, horario: [{ ...clase932, grupo: '932', dia: 'jue', hora: 10, duracion: 1 } as Clase] }
    expect(evaluarProyecto(enJueves).desglose.restriccionObligatoria.cantidad).toBe(0)
    expect(evaluarProyecto(aplicarATodos(enJueves, 'actividades-isyte-matutino')).desglose.restriccionObligatoria.cantidad).toBe(1)
  })
})
