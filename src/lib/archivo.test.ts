// Pruebas de la copia "al abrir" (Restablecer y "(modificado)") al cargar un respaldo.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { useInterfaz } from '../store/interfaz.ts'
import { useProyecto } from '../store/proyecto.ts'
import { abrirRespaldo, cargar, ejemplo } from './archivo.ts'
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
})
