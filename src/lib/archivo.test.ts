// Pruebas de la copia "al abrir" (Restablecer y "(modificado)") al cargar un respaldo.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { useInterfaz } from '../store/interfaz.ts'
import { useProyecto } from '../store/proyecto.ts'
import { abrirRespaldo, cargar, ejemplo, haySinGuardar, respaldoActual } from './archivo.ts'
import { proyectoNuevo } from './proyecto.ts'
import { cambiosDesdeAbrir } from './cambios.ts'

/** El sintético con P01 sin horas ocupadas, como quedaría en el respaldo tras editarlo. */
function sinteticoModificado() {
  const p = ejemplo('sintetico')
  p.profesores[0] = { ...p.profesores[0], ocupado: [] }
  return p
}

describe('abrirRespaldo', () => {
  test('con origen de ejemplo, la copia al abrir es el ejemplo y sigue "(modificado)"', () => {
    const proyecto = sinteticoModificado()
    abrirRespaldo({ proyecto, origen: 'sintetico' })
    expect(useProyecto.getState().proyecto).toBe(proyecto)
    expect(useInterfaz.getState().origen).toBe('sintetico')
    expect(useInterfaz.getState().proyectoAlAbrir).toEqual(ejemplo('sintetico'))
    expect(cambiosDesdeAbrir(proyecto, useInterfaz.getState().proyectoAlAbrir)).toEqual(['los datos de algún profesor (nombre, disponibilidad o materias)'])
  })

  test('el horario publicado también usa su ejemplo', () => {
    const proyecto = ejemplo('publicado')
    proyecto.salones[0] = { ...proyecto.salones[0], capacidad: 1 }
    abrirRespaldo({ proyecto, origen: 'publicado' })
    expect(useInterfaz.getState().proyectoAlAbrir).toEqual(ejemplo('publicado'))
  })

  test('con origen archivo o corrida, la copia es el propio respaldo', () => {
    for (const origen of ['archivo', 'corrida'] as const) {
      const proyecto = sinteticoModificado()
      abrirRespaldo({ proyecto, origen })
      expect(useInterfaz.getState().proyectoAlAbrir).toEqual(proyecto)
      expect(useInterfaz.getState().proyectoAlAbrir).not.toBe(proyecto)
      expect(cambiosDesdeAbrir(proyecto, useInterfaz.getState().proyectoAlAbrir)).toEqual([])
    }
  })

  test('cargar un archivo toma su copia', () => {
    const proyecto = sinteticoModificado()
    cargar(proyecto, 'archivo')
    expect(useInterfaz.getState().proyectoAlAbrir).toEqual(proyecto)
  })

  test('proyecto nuevo: el respaldo guarda la copia al abrir y los cambios sin guardar', () => {
    const nuevo = proyectoNuevo(ejemplo('sintetico'), { carrera: 'ISC', periodo: '2027-1' }, 'plantilla')
    cargar(nuevo, 'nuevo')
    expect(haySinGuardar()).toBe(false)
    expect(respaldoActual().sinGuardar).toBeUndefined()
    useProyecto.getState().actualizar((p) => ({ ...p, salones: p.salones.slice(1) }))
    expect(haySinGuardar()).toBe(true)
    const respaldo = JSON.parse(JSON.stringify(respaldoActual()))
    expect(respaldo.alAbrir).toEqual(nuevo)
    expect(respaldo.sinGuardar).toBe(true)
    cargar(ejemplo('sintetico'), 'sintetico')
    abrirRespaldo(respaldo)
    expect(useInterfaz.getState().origen).toBe('nuevo')
    expect(useInterfaz.getState().proyectoAlAbrir).toEqual(nuevo)
    expect(cambiosDesdeAbrir(useProyecto.getState().proyecto, useInterfaz.getState().proyectoAlAbrir)).toEqual(['los salones'])
    expect(haySinGuardar()).toBe(true)
  })

  test('después de una corrida, la base sigue siendo la copia al abrir; un ejemplo no guarda copia', () => {
    const nuevo = proyectoNuevo(ejemplo('sintetico'), { carrera: 'ISC', periodo: '2027-1' }, 'blanco')
    cargar(nuevo, 'nuevo')
    useProyecto.getState().actualizar((p) => ({ ...p, configuracion: { ...p.configuracion, periodo: '2027-2' } }))
    useInterfaz.getState().setOrigen('corrida')
    const respaldo = respaldoActual()
    expect(respaldo.alAbrir).toEqual(nuevo)
    abrirRespaldo(JSON.parse(JSON.stringify(respaldo)))
    expect(useInterfaz.getState().proyectoAlAbrir).toEqual(nuevo)
    cargar(ejemplo('sintetico'), 'sintetico')
    expect(respaldoActual().alAbrir).toBeUndefined()
  })
})
