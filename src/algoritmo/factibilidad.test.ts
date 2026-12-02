// Pruebas de la validación de factibilidad previa.

import { describe, expect, test } from 'vitest'
import { DIAS, type Casilla, type Proyecto } from '../modelo/index.ts'
import { revisarDisponibilidadGrupos, revisarDisponibilidadProfesores, validarFactibilidad } from './factibilidad.ts'
import { clase, proyectoBase } from './prueba-util.ts'

/** El profesor ocupado en todo salvo las casillas dadas. */
function soloLibre(proyecto: Proyecto, id: string, libres: Casilla[]) {
  const libre = new Set(libres.map(([d, h]) => `${d}${h}`))
  const ocupado: Casilla[] = []
  for (const d of DIAS) for (let h = 0; h < 24; h++) if (!libre.has(`${d}${h}`)) ocupado.push([d, h])
  proyecto.profesores.find((p) => p.id === id)!.ocupado = ocupado
}

const de = (p: Proyecto, grupo: string) => revisarDisponibilidadGrupos(p).find((r) => r.grupo === grupo)!
const deProfesor = (p: Proyecto, id: string) => revisarDisponibilidadProfesores(p).find((r) => r.profesor === id)!

describe('disponibilidad por grupo', () => {
  test('el proyecto base tiene margen', () => {
    for (const r of revisarDisponibilidadGrupos(proyectoBase())) expect(r.nivel).toBe('ok')
  })

  test('error si las horas de un profesor no caben en sus casillas libres (subconjunto de un profesor)', () => {
    // P02 da prog HL y bd HL al 931, los dos en subgrupos: 8 h, porque el mismo profesor no puede dar
    // la A y la B a la vez (un L de 2 h dividido son 4 h). Tiene 2 casillas.
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8]])
    const r = de(p, '931')
    expect(r.nivel).toBe('error')
    expect(r.profesores).toEqual(['P02'])
    expect([r.horas, r.casillas]).toEqual([8, 2])
    expect(r.mensaje).toContain('Faltan 6 h')
    // El total del grupo sí cabe: lo detecta el subconjunto, no la suma.
    expect(r.horasGrupo).toBeLessThan(60)
  })

  test('aviso si caben con menos del 20% de margen', () => {
    // 8 h de P02 en 8 casillas (2 por día, que es su máximo).
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8], ['mar', 7], ['mar', 8], ['mie', 7], ['mie', 8], ['vie', 7], ['vie', 8]])
    const r = de(p, '931')
    expect([r.horas, r.casillas]).toEqual([8, 8])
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

  test('las horas cubiertas por clases fijas no cuentan, por subgrupo', () => {
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8], ['mar', 7], ['mar', 8]])
    // bd HL A y B fijas: solo queda prog HL, 2 h por subgrupo = 4 h.
    p.horario = [
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'mie', hora: 7, duracion: 2, fija: true }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'jue', hora: 7, duracion: 2, fija: true }),
    ]
    let r = de(p, '931')
    expect(r.horas).toBe(4)
    expect(r.nivel).toBe('aviso')
    // Solo la A fija: faltan la B de bd (2 h) y prog A y B (4 h).
    p.horario = p.horario.slice(0, 1)
    r = de(p, '931')
    expect(r.horas).toBe(6)
    expect(r.nivel).toBe('error')
  })

  test('sin profesor, la A y la B cuentan una vez (pueden ir a la misma hora)', () => {
    const p = proyectoBase()
    for (const a of p.asignaciones) a.profesor = null
    // 931 con profesores: mat 3 + prog HC 2 + prog HL 4 + bd HL 4 + tres 3 + red 4 + cinco 5 = 25 h.
    // Sin profesores, prog HL y bd HL cuentan 2 cada uno: 21 h.
    expect(de(proyectoBase(), '931').horasGrupo).toBe(25)
    expect(de(p, '931').horasGrupo).toBe(21)
  })

  test('horas del grupo: completo + máx(A, B); la A y la B de un mismo profesor no se encima', () => {
    // 931: completo = mat 3 + prog HC 2 + tres 3 + red 4 + cinco 5 = 17; A = prog 2 + bd 2; B igual.
    // Con P02 en los dos laboratorios, sus A + B son 8 h que no pueden coincidir: 17 + 8 = 25.
    expect(de(proyectoBase(), '931').horasGrupo).toBe(25)
    // bd HL con P01: la A de prog puede ir con la B de bd; cada profesor da 4 h en subgrupos: 17 + 4 = 21.
    const p = proyectoBase()
    p.asignaciones.find((a) => a.grupo === '931' && a.materia === 'bd')!.profesor = 'P01'
    expect(de(p, '931').horasGrupo).toBe(21)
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

describe('disponibilidad por profesor', () => {
  test('proyecto base: P01 con margen; P02 justo por su máximo de 2 h por día', () => {
    const p = proyectoBase()
    expect(deProfesor(p, 'P01').nivel).toBe('ok')
    // P02: 10 h (8 de laboratorios en subgrupos + 2 en 932) en 5 días × 2 h = 10 casillas.
    const p02 = deProfesor(p, 'P02')
    expect([p02.horas, p02.casillas, p02.nivel]).toEqual([10, 10, 'aviso'])
  })

  test('cuenta los subgrupos por separado y suma todos sus grupos', () => {
    // P02: 931 prog HL y bd HL en subgrupos (8 h) + 932 mat HC (2 h) = 10 h.
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8], ['mar', 7], ['mar', 8], ['mie', 7], ['mie', 8], ['vie', 7], ['vie', 8]])
    const r = deProfesor(p, 'P02')
    expect([r.horas, r.casillas]).toEqual([10, 8])
    expect(r.nivel).toBe('error')
    expect(r.mensaje).toContain('Faltan 2 h')
  })
})

describe('validarFactibilidad', () => {
  test('mensajes por grupo, por profesor, salón que cumpla y componentes sin profesor', () => {
    const p = proyectoBase()
    soloLibre(p, 'P02', [['lun', 7], ['lun', 8]])
    p.grupos.find((g) => g.id === '932')!.alumnos = 100
    const hallazgos = validarFactibilidad(p)
    const grupo = hallazgos.find((h) => h.regla === 'disponibilidadGrupo')!
    expect(grupo).toMatchObject({ nivel: 'error', grupo: '931' })
    expect(grupo.mensaje).toMatch(/^931: 8 h de clase con P02/)
    expect(hallazgos.find((h) => h.regla === 'disponibilidadProfesor')).toMatchObject({ nivel: 'error', profesor: 'P02' })
    expect(hallazgos.filter((h) => h.regla === 'salonQueCumpla').map((h) => h.grupo)).toEqual(['932', '932'])
    expect(hallazgos.find((h) => h.regla === 'sinProfesor')).toMatchObject({ nivel: 'aviso' })
  })
})
