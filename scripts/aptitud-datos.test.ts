// Pruebas de la aptitud con los archivos de datos. La velocidad se mide en `npm run evaluar`, en
// Node directo: dentro de Vitest las llamadas entre módulos pasan por una capa extra y salen más lentas.
// Uso: npm test

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import { evaluarProyecto } from '../src/algoritmo/aptitud.ts'
import { REGLAS } from '../src/algoritmo/reglas.ts'
import type { Proyecto } from '../src/modelo/index.ts'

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

test('horario-real.json: 20 horas sin cubrir por los subgrupos no publicados', () => {
  const real = cargar('horario-real.json')
  const r = evaluarProyecto(real, { detalle: true })
  assert.equal(r.desglose.horasSinCubrir.cantidad, 20)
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
  const sin = evaluarProyecto(real, { excluir: ['horasSinCubrir'] })
  assert.equal(sin.duras, r.duras - 20)
})
