// Pruebas de la aptitud con los archivos de datos. La velocidad se mide en `npm run evaluar`, en
// Node directo: dentro de Vitest las llamadas entre módulos pasan por una capa extra y salen más lentas.
// Uso: npm test

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import { evaluarProyecto } from '../src/algoritmo/aptitud.ts'
import { REGLAS } from '../src/algoritmo/reglas.ts'
import { subgruposNecesarios, type Proyecto } from '../src/modelo/index.ts'

function cargar(nombre: string): Proyecto {
  return JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'datos', nombre), 'utf8')) as Proyecto
}

test('ejemplo-mini.json no tiene violaciones duras', () => {
  const r = evaluarProyecto(cargar('ejemplo-mini.json'), { detalle: true })
  assert.deepEqual(
    r.violaciones.filter((v) => v.tipo === 'dura'),
    [],
  )
})

test('sintetico.json: 972 Aplicaciones Móviles L A y B con el mismo profesor a la misma hora es choque de profesor', () => {
  // Caso encontrado en una corrida: A en E40-DIBB y B en E45-LR, jueves de 19 a 21, los dos con el
  // profesor asignado (entonces P02). La excepción de A y B a la misma hora es solo de grupo.
  const p = cargar('sintetico.json')
  const asignacion = p.asignaciones.find((a) => a.grupo === '972' && a.materia === 'aplicaciones-moviles' && a.componente === 'HL')!
  assert.equal(asignacion.subgrupos, 2)
  const profesor = asignacion.profesor!
  assert.ok(profesor)
  const bloque = (subgrupo: 1 | 2, salon: string) => ({
    id: `moviles-${subgrupo}`,
    grupo: '972',
    materia: 'aplicaciones-moviles',
    componente: 'HL' as const,
    subgrupo,
    profesor,
    salon,
    dia: 'jue' as const,
    hora: 19,
    duracion: 2,
    fija: false,
  })
  const juntos = evaluarProyecto({ ...p, horario: [bloque(1, 'E40-DIBB'), bloque(2, 'E45-LR')] }, { detalle: true })
  assert.equal(juntos.desglose.choqueProfesor.cantidad, 2)
  assert.equal(juntos.desglose.choqueGrupo.cantidad, 0)
  assert.equal(juntos.desglose.choqueSalon.cantidad, 0)
  const v = juntos.violaciones.find((x) => x.regla === 'choqueProfesor')!
  assert.equal(v.profesor, profesor)
  assert.equal(v.clases.length, 2)
  // La B a otra hora del mismo día: sin choque de profesor.
  const separados = evaluarProyecto({ ...p, horario: [bloque(1, 'E40-DIBB'), { ...bloque(2, 'E45-LR'), hora: 17 }] })
  assert.equal(separados.desglose.choqueProfesor.cantidad, 0)
})

test('instancia: subgrupos solo por capacidad', () => {
  const instancia = cargar('isyte-2026-2.json')
  const porGrupo = (p: Proyecto) =>
    Object.fromEntries(p.grupos.map((g) => [g.id, p.asignaciones.filter((a) => a.grupo === g.id && a.subgrupos === 2).length]))
  const esperado = { '931': 0, '932': 0, '941': 4, '952': 8, '961': 0, '972': 5, '982': 0 }
  assert.deepEqual(porGrupo(instancia), esperado)
  assert.deepEqual(porGrupo(cargar('sintetico.json')), esperado)
  for (const a of instancia.asignaciones) {
    const materia = instancia.materias.find((m) => m.id === a.materia)!
    const grupo = instancia.grupos.find((g) => g.id === a.grupo)!
    assert.equal(a.subgrupos ?? 1, subgruposNecesarios(materia, a.componente, grupo.alumnos, instancia.salones), `${a.grupo} ${a.materia}`)
  }
})

test('horario-real.json: cubre todas sus horas; solo 952 Administración de Sistemas Operativos L va en subgrupos', () => {
  const real = cargar('horario-real.json')
  const r = evaluarProyecto(real, { detalle: true })
  // Un componente con un solo subgrupo publicado se importa como grupo completo: no faltan horas.
  assert.equal(r.desglose.horasSinCubrir.cantidad, 0)
  assert.deepEqual(
    real.asignaciones.filter((a) => a.subgrupos === 2).map((a) => `${a.grupo} ${a.materia} ${a.componente}`),
    ['952 administracion-sistemas-operativos HL'],
  )
  assert.deepEqual(
    real.horario.filter((c) => c.subgrupo).map((c) => `${c.subgrupo} ${c.dia}`).sort(),
    ['1 vie', '2 mie'],
  )
  // 931 Programación Estructurada L: una sola clase del grupo completo en E40-DIBA (miércoles de 9 a 11).
  const pe = real.horario.filter((c) => c.grupo === '931' && c.materia === 'programacion-estructurada' && c.componente === 'HL')
  assert.deepEqual(
    pe.map((c) => [c.subgrupo, c.salon, c.dia, c.hora, c.duracion]),
    [[undefined, 'E40-DIBA', 'mie', 9, 2]],
  )
  // Las reglas de profesor no aplican porque no hay profesores.
  for (const regla of ['choqueProfesor', 'disponibilidadProfesor', 'maxHorasDia', 'prefiereNo'] as const) {
    assert.equal(r.desglose[regla].cantidad, 0)
  }
  // La clase virtual fija del 931 (lunes de 21 a 23) no cuenta como fuera de horario.
  assert.equal(r.desglose.fueraDeHorario.cantidad, 0)
  for (const regla of REGLAS) {
    const suma = r.violaciones.filter((v) => v.regla === regla).reduce((s, v) => s + v.cantidad, 0)
    assert.equal(suma, r.desglose[regla].cantidad, regla)
  }
})
