// El algoritmo con los archivos de datos. Uso: npm test

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import { ejecutar } from '../src/algoritmo/memetico.ts'
import type { Proyecto } from '../src/modelo/index.ts'

function cargar(nombre: string): Proyecto {
  return JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'datos', nombre), 'utf8')) as Proyecto
}

test('ejemplo-mini.json: desde cero (solo con su clase fija) llega a 0 duras', () => {
  const proyecto = cargar('ejemplo-mini.json')
  proyecto.horario = proyecto.horario.filter((c) => c.fija)
  const r = ejecutar(proyecto, { parametros: { semilla: 1, poblacion: 10, generaciones: 20 } })
  assert.equal(r.aptitud.duras, 0)
  for (const fija of proyecto.horario) assert.deepEqual(r.horario.find((c) => c.id === fija.id), fija)
})
