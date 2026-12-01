// Pruebas de la validación de factibilidad previa.

import { describe, expect, test } from 'vitest'
import { DIAS, type Casilla, type Proyecto } from '../modelo/index.ts'
import { revisarDisponibilidadGrupos, validarFactibilidad } from './factibilidad.ts'
import { clase, proyectoBase } from './prueba-util.ts'

/** P02 ocupado en todo salvo las casillas dadas. */
function soloLibre(proyecto: Proyecto, id: string, libres: Casilla[]) {
  const libre = new Set(libres.map(([d, h]) => `${d}${h}`))
  const ocupado: Casilla[] = []
  for (const d of DIAS) for (let h = 0; h < 24; h++) if (!libre.has(`${d}${h}`)) ocupado.push([d, h])
  proyecto.profesores.find((p) => p.id === id)!.ocupado = ocupado
}

const de = (p: Proyecto, grupo: string) => revisarDisponibilidadGrupos(p).find((r) => r.grupo === grupo)!

describe('disponibilidad por grupo', () => {
  test('el proyecto base tiene margen', () => {
    for (const r of revisarDisponibilidadGrupos(proyectoBase())) expect(r.nivel).toBe('ok')
  })

  test('error si las horas de un profesor no caben en sus casillas libres (subconjunto de un profesor)', () => {
    // P02 da prog HL y bd HL al 931: 4 h por alumno (cada subgrupo cuenta una vez), con 2 casillas.
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8]])
    const r = de(p, '931')
    expect(r.nivel).toBe('error')
    expect(r.profesores).toEqual(['P02'])
    expect([r.horas, r.casillas]).toEqual([4, 2])
    expect(r.mensaje).toContain('Faltan 2 h')
    // El total del grupo sí cabe: lo detecta el subconjunto, no la suma.
    expect(r.horasPorAlumno).toBeLessThan(60)
  })

  test('aviso si caben con menos del 20% de margen', () => {
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8], ['mar', 7], ['mar', 8]])
    const r = de(p, '931')
    expect(r.nivel).toBe('aviso')
    expect(r.margen).toBe(0)
  })

  test('maxHorasDia limita las casillas de cada día', () => {
    // P01 da 9 h al 931 (mat HC 2 + HT 1, prog HC 2, red HC 4); con 1 h por día solo tiene 5 casillas.
    const p = proyectoBase()
    p.profesores.find((x) => x.id === 'P01')!.maxHorasDia = 1
    const r = de(p, '931')
    expect(r.nivel).toBe('error')
    expect(r.profesores).toContain('P01')
  })

  test('las horas cubiertas por clases fijas no cuentan', () => {
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8]])
    p.horario = [
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'mar', hora: 7, duracion: 2, fija: true }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 2, fija: true }),
    ]
    const r = de(p, '931')
    expect(r.horas).toBe(2)
    expect(r.nivel).toBe('aviso')
  })

  test('las restricciones obligatorias del grupo quitan casillas', () => {
    // 932 (vespertino) con su único profesor libre solo el jueves de 11 a 12, que es hora universitaria.
    const p = proyectoBase()
    soloLibre(p, 'P02', [['jue', 11]])
    soloLibre(p, 'P01', [['jue', 11]])
    const r = de(p, '932')
    expect(r.casillas).toBe(0)
    expect(r.nivel).toBe('error')
  })
})

describe('validarFactibilidad', () => {
  test('mensajes por grupo, salón que cumpla y componentes sin profesor', () => {
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8]])
    p.grupos.find((g) => g.id === '932')!.alumnos = 100
    const hallazgos = validarFactibilidad(p)
    const grupo = hallazgos.find((h) => h.regla === 'disponibilidadGrupo')!
    expect(grupo).toMatchObject({ nivel: 'error', grupo: '931' })
    expect(grupo.mensaje).toMatch(/^931: 4 h por alumno con P02/)
    expect(hallazgos.filter((h) => h.regla === 'salonQueCumpla').map((h) => h.grupo)).toEqual(['932', '932'])
    expect(hallazgos.find((h) => h.regla === 'sinProfesor')).toMatchObject({ nivel: 'aviso' })
  })
})
