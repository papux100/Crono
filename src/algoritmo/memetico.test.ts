// Pruebas del núcleo del algoritmo: azar, representación, operadores y corrida completa.

import { describe, expect, test } from 'vitest'
import type { Clase, ParametrosAlgoritmo, Proyecto } from '../modelo/index.ts'
import { crearAzar } from './azar.ts'
import { ELITE, crearCorrida, ejecutar } from './memetico.ts'
import { crearCambio, cruzar, moverN2, moverN3, mutar } from './operadores.ts'
import { clase, proyectoBase } from './prueba-util.ts'
import { horaValida, individuoVacio, parametrosDe, prepararProblema } from './representacion.ts'

const RAPIDO: Partial<ParametrosAlgoritmo> = { poblacion: 8, generaciones: 6, paroSinMejora: 100, pasosBusquedaLocal: 40 }
const sinReloj = { reloj: () => 0 }

/** Proyecto base con una clase fija del 931 (Matemáticas HT, viernes de 12 a 13). */
function conFija(): { proyecto: Proyecto; fija: Clase } {
  const proyecto = proyectoBase()
  const fija = clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'vie', hora: 12, duracion: 1, fija: true })
  proyecto.horario = [fija]
  return { proyecto, fija }
}

describe('azar', () => {
  test('la misma semilla da la misma secuencia y otra semilla otra', () => {
    const a = crearAzar(42)
    const b = crearAzar(42)
    const c = crearAzar(43)
    const sa = Array.from({ length: 20 }, () => a.numero())
    expect(Array.from({ length: 20 }, () => b.numero())).toEqual(sa)
    expect(Array.from({ length: 20 }, () => c.numero())).not.toEqual(sa)
    expect(sa.every((x) => x >= 0 && x < 1)).toBe(true)
  })

  test('entero, elegir y barajar', () => {
    const azar = crearAzar(1)
    for (let k = 0; k < 100; k++) {
      const n = azar.entero(5)
      expect(Number.isInteger(n) && n >= 0 && n < 5).toBe(true)
    }
    expect(['x']).toContain(azar.elegir(['x']))
    expect(azar.barajar([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5])
  })
})

describe('representación', () => {
  test('genes con la partición preferida, por subgrupo, y las fijas descontadas', () => {
    const { proyecto } = conFija()
    const pr = prepararProblema(proyecto, parametrosDe(proyecto))
    const ids = pr.genes.map((g) => g.id)
    // cinco (5 h) → 2 + 2 + 1
    expect(pr.genes.filter((g) => g.id.startsWith('931-cinco-HC')).map((g) => g.duracion)).toEqual([2, 2, 1])
    // prog HL en subgrupos: un bloque de 2 por subgrupo
    expect(ids).toContain('931-prog-HL-A-1')
    expect(ids).toContain('931-prog-HL-B-1')
    // mat HT (1 h) la cubre la fija: no hay gen móvil
    expect(ids.filter((id) => id.startsWith('931-mat-HT'))).toEqual([])
    expect(pr.genes[0].fija).toBe(true)
    expect(Array.from(pr.movibles)).not.toContain(0)
  })

  test('el dominio de salones respeta capacidad y equipo', () => {
    const proyecto = proyectoBase()
    const pr = prepararProblema(proyecto, parametrosDe(proyecto))
    const salones = proyecto.salones
    for (const i of pr.movibles) {
      const gen = pr.genes[i]
      for (const s of gen.salones) {
        expect(salones[s].virtual).toBeFalsy()
        expect(salones[s].proyector).toBe(true)
        if (gen.comp === 1) expect(salones[s].computadoras).toBe(true)
      }
    }
  })
})

describe('operadores', () => {
  test('N2 y N3 no sacan bloques del horario y deshacen sin cambiar nada', () => {
    const proyecto = proyectoBase()
    const pr = prepararProblema(proyecto, parametrosDe(proyecto))
    const ind = individuoVacio(pr)
    const cinco = pr.genes.findIndex((g) => g.id === '931-cinco-HC-1') // 2 h
    const mat = pr.genes.findIndex((g) => g.id === '931-mat-HT-1') // 1 h
    ind.hora[mat] = 20 // 20–21: cabe con 1 h, no con 2
    const cambio = crearCambio()
    expect(moverN2(pr, null, ind, cinco, mat, cambio)).toBe(false)
    expect(cambio.n).toBe(0)
    ind.hora[mat] = 9
    expect(moverN2(pr, null, ind, cinco, mat, cambio)).toBe(true)
    expect(ind.hora[cinco]).toBe(9)
    const otro = pr.genes.findIndex((g) => g.id === '931-red-HC-1')
    expect(moverN3(pr, null, ind, cinco, mat, otro, cambio)).toBe(true)
    for (const i of [cinco, mat, otro]) expect(horaValida(pr, ind.hora[i], pr.genes[i].duracion)).toBe(true)
  })

  test('la mutación nunca toca las fijas y la cruza copia grupos completos', () => {
    const { proyecto } = conFija()
    const pr = prepararProblema(proyecto, parametrosDe(proyecto))
    const azar = crearAzar(3)
    const a = individuoVacio(pr)
    const b = individuoVacio(pr)
    for (const i of pr.movibles) {
      b.hora[i] = 15
      b.dia[i] = 2
    }
    for (let k = 0; k < 200; k++) mutar(pr, a, azar)
    expect([a.dia[0], a.hora[0]]).toEqual([4, 12])
    for (let k = 0; k < 20; k++) {
      const hijo = cruzar(pr, a, b, azar)
      for (const genes of pr.genesPorGrupo) {
        const deA = Array.from(genes).every((i) => hijo.dia[i] === a.dia[i] && hijo.hora[i] === a.hora[i])
        const deB = Array.from(genes).every((i) => hijo.dia[i] === b.dia[i] && hijo.hora[i] === b.hora[i])
        expect(deA || deB).toBe(true)
      }
    }
  })
})

describe('corrida', () => {
  test('la misma semilla da el mismo resultado', () => {
    const uno = ejecutar(proyectoBase(), { parametros: { ...RAPIDO, semilla: 7 }, ...sinReloj })
    const dos = ejecutar(proyectoBase(), { parametros: { ...RAPIDO, semilla: 7 }, ...sinReloj })
    expect(dos.horario).toEqual(uno.horario)
    expect(dos.historial).toEqual(uno.historial)
    expect(dos.evaluaciones).toBe(uno.evaluaciones)
    const otra = ejecutar(proyectoBase(), { parametros: { ...RAPIDO, semilla: 8 }, ...sinReloj })
    expect(otra.horario).not.toEqual(uno.horario)
  })

  test('el elitismo nunca empeora al mejor, en memético y en genético', () => {
    for (const tipo of ['memetico', 'genetico'] as const) {
      for (const semilla of [1, 2, 3]) {
        const r = ejecutar(proyectoBase(), { parametros: { ...RAPIDO, generaciones: 10, tipo, semilla } })
        for (let k = 1; k < r.historial.length; k++) {
          const antes = r.historial[k - 1].mejor
          const ahora = r.historial[k].mejor
          expect(ahora.duras - antes.duras || ahora.blandas - antes.blandas).toBeLessThanOrEqual(0)
        }
        // El resultado final es el mejor del historial.
        const ultimo = r.historial[r.historial.length - 1].mejor
        expect([r.aptitud.duras, r.aptitud.blandas]).toEqual([ultimo.duras, ultimo.blandas])
      }
    }
  })

  test('las fijas no se mueven y el dominio evita horas, capacidad y equipo', () => {
    const { proyecto, fija } = conFija()
    const r = ejecutar(proyecto, { parametros: { ...RAPIDO, semilla: 5 } })
    expect(r.horario.find((c) => c.id === fija.id)).toEqual(fija)
    for (const regla of ['horasSinCubrir', 'fueraDeHorario', 'capacidad', 'computadoras', 'proyector', 'claseSinAsignacion'] as const) {
      expect(r.aptitud.desglose[regla].cantidad).toBe(0)
    }
  })

  test('con tipo genético no hay búsqueda local', () => {
    const p = { ...RAPIDO, tipo: 'genetico' as const, semilla: 1 }
    const r = ejecutar(proyectoBase(), { parametros: p })
    // Población inicial + (población - élite) hijos por generación, una evaluación cada uno.
    expect(r.evaluaciones).toBe(p.poblacion! + (p.poblacion! - ELITE) * r.generaciones)
    const m = ejecutar(proyectoBase(), { parametros: { ...p, tipo: 'memetico' } })
    expect(m.evaluaciones).toBeGreaterThan(r.evaluaciones)
  })

  test('progreso por paso, cancelar y paro sin mejora', () => {
    const corrida = crearCorrida(proyectoBase(), { parametros: { ...RAPIDO, semilla: 2 } })
    const p0 = corrida.paso()
    expect(p0?.generacion).toBe(0)
    expect(corrida.paso()?.generacion).toBe(1)
    corrida.cancelar()
    expect(corrida.paso()).toBeNull()
    expect(corrida.terminada).toBe(true)
    expect(corrida.resultado().motivo).toBe('cancelado')

    const r = ejecutar(proyectoBase(), { parametros: { ...RAPIDO, generaciones: 500, paroSinMejora: 3, semilla: 2 } })
    expect(r.motivo).toBe('sinMejora')
    expect(r.generaciones).toBeLessThan(500)
  })

  test('límite de tiempo (reloj falso que avanza 50 ms por consulta)', () => {
    let t = 0
    const r = ejecutar(proyectoBase(), {
      parametros: { ...RAPIDO, generaciones: 1000, paroSinMejora: 1000, semilla: 1 },
      reloj: () => (t += 50),
      limiteMs: 1000,
    })
    expect(r.motivo).toBe('tiempo')
    expect(r.generaciones).toBeLessThan(1000)
    expect(r.historial[r.historial.length - 1].ms).toBeGreaterThanOrEqual(1000)
  })

  test('límite de evaluaciones: para al terminar la generación que lo alcanza', () => {
    const p = { ...RAPIDO, tipo: 'genetico' as const, generaciones: 10_000, paroSinMejora: 10_000, semilla: 4 }
    const r = ejecutar(proyectoBase(), { parametros: p, limiteEvaluaciones: 100 })
    expect(r.motivo).toBe('evaluaciones')
    // Genético: población inicial + (población − élite) por generación.
    const porGeneracion = p.poblacion! - ELITE
    expect(r.evaluaciones).toBeGreaterThanOrEqual(100)
    expect(r.evaluaciones).toBeLessThan(100 + porGeneracion)
  })
})
