// Pruebas de "Recalcular subgrupos".
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { validarFactibilidad } from '../algoritmo/factibilidad.ts'
import { clase, proyectoBase } from '../algoritmo/prueba-util.ts'
import { salonCumple, type Proyecto } from '../modelo/index.ts'
import datosSintetico from '../../datos/sintetico.json'
import { cambiarSalon } from './salones.ts'
import { diferenciasNuevas, diferenciasSubgrupos, recalcularSubgrupos } from './subgrupos.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto

describe('diferenciasSubgrupos', () => {
  test('en el proyecto base, prog L y bd L van en subgrupos aunque el 931 (25) cabe entero en LAB (26)', () => {
    expect(diferenciasSubgrupos(proyectoBase()).map((d) => `${d.grupo} ${d.materia} ${d.componente} ${d.actual}>${d.nuevo}`)).toEqual([
      '931 prog HL 2>1',
      '931 bd HL 2>1',
    ])
  })

  test('con LAB de 20 ya no cabe entero: los subgrupos actuales son los correctos', () => {
    const p = cambiarSalon(proyectoBase(), 'LAB', { capacidad: 20 })
    expect(diferenciasSubgrupos(p)).toEqual([])
  })

  test('se ignoran las que no caben ni a la mitad (las marca la validación)', () => {
    const p = proyectoBase()
    p.grupos[1].alumnos = 200
    expect(diferenciasSubgrupos(p).filter((d) => d.grupo === '932')).toEqual([])
  })

  test('el sintético no tiene diferencias: sus subgrupos salen de la misma regla', () => {
    expect(diferenciasSubgrupos(sintetico())).toEqual([])
  })
})

describe('diferenciasNuevas', () => {
  test('solo las que no estaban al abrir', () => {
    const alAbrir = proyectoBase()
    expect(diferenciasNuevas(structuredClone(alAbrir), alAbrir)).toEqual([])
    const p = structuredClone(alAbrir)
    p.grupos[1].alumnos = 41 // 932 · mat HC y HT ya no caben enteros en un aula de 40
    expect(diferenciasNuevas(p, alAbrir).map((d) => `${d.grupo} ${d.materia} ${d.componente} ${d.nuevo}`)).toEqual(['932 mat HC 2', '932 mat HT 2'])
  })
})

describe('recalcularSubgrupos', () => {
  test('actualiza las asignaciones, quita las clases no fijas y deja las fijas con aviso; no muta', () => {
    const base = proyectoBase()
    base.horario = [
      clase({ id: 'a', grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ id: 'b', grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 2, fija: true }),
      clase({ id: 'c', grupo: '931', materia: 'mat', componente: 'HC', dia: 'mie', hora: 7, duracion: 2 }),
    ]
    const copia = structuredClone(base)
    const r = recalcularSubgrupos(base)
    expect(base).toEqual(copia)
    expect(r.cambiadas).toHaveLength(2)
    expect(r.proyecto.asignaciones.find((a) => a.materia === 'prog' && a.componente === 'HL')).toEqual({
      grupo: '931',
      materia: 'prog',
      componente: 'HL',
      profesor: 'P02',
    })
    expect(r.proyecto.horario.map((c) => c.id)).toEqual(['b', 'c'])
    expect(r.clasesQuitadas).toBe(1)
    expect(r.fijasAfectadas.map((c) => c.id)).toEqual(['b'])
    expect(diferenciasSubgrupos(r.proyecto)).toEqual([])
  })

  test('de 1 a 2 pone subgrupos: 2', () => {
    const p = proyectoBase()
    p.grupos[1].alumnos = 41
    const r = recalcularSubgrupos(p)
    expect(r.proyecto.asignaciones.filter((a) => a.grupo === '932' && a.materia === 'mat').map((a) => a.subgrupos)).toEqual([2, 2])
  })

  test('sintético con E45-LAB ISYTE de 20: salonQueCumpla en los laboratorios que ya no caben enteros, y recalcular lo resuelve', () => {
    const p = cambiarSalon(sintetico(), 'E45-LAB ISYTE', { capacidad: 20 })
    // Las que esperamos, calculadas con salonCumple sobre los salones modificados (no escritas a mano).
    const grupos = new Map(p.grupos.map((g) => [g.id, g]))
    const materias = new Map(p.materias.map((m) => [m.id, m]))
    const esperadas = p.asignaciones
      .filter((a) => (a.subgrupos ?? 1) === 1)
      .filter((a) => !p.salones.some((s) => !s.virtual && salonCumple(s, materias.get(a.materia)!, a.componente, grupos.get(a.grupo)!.alumnos)))
      .map((a) => `${a.grupo} ${a.materia} ${a.componente}`)
    expect(esperadas.length).toBeGreaterThan(0)

    const sinSalon = validarFactibilidad(p).filter((h) => h.regla === 'salonQueCumpla')
    expect(sinSalon).toHaveLength(esperadas.length)
    expect(new Set(sinSalon.map((h) => h.grupo))).toEqual(new Set(esperadas.map((e) => e.split(' ')[0])))
    expect(diferenciasSubgrupos(p).map((d) => `${d.grupo} ${d.materia} ${d.componente}`)).toEqual(esperadas)
    expect(diferenciasSubgrupos(p).every((d) => d.actual === 1 && d.nuevo === 2)).toBe(true)

    const r = recalcularSubgrupos(p)
    expect(validarFactibilidad(r.proyecto).filter((h) => h.regla === 'salonQueCumpla')).toEqual([])
    // La clase fija del sintético (931 Metodología T, virtual) no es de un laboratorio: no se toca.
    expect(r.fijasAfectadas).toEqual([])
  })
})
