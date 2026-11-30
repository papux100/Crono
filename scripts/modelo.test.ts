// Pruebas de las funciones puras de src/modelo: particiones, salonCumple y subgruposNecesarios.
//
// Uso: npm test

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  PESOS_POR_DEFECTO,
  particion,
  particiones,
  salonCumple,
  subgruposNecesarios,
  type Materia,
  type Salon,
} from '../src/modelo/index.ts'

test('particiones permitidas, la preferida primero', () => {
  assert.deepEqual(particiones(1), [[1]])
  assert.deepEqual(particiones(2), [[2], [1, 1]])
  assert.deepEqual(particiones(3), [[2, 1], [1, 1, 1]])
  assert.deepEqual(particiones(4), [[2, 2], [2, 1, 1]])
  assert.deepEqual(particiones(5), [[2, 3], [2, 2, 1]])
  assert.deepEqual(particiones(6), [[2, 2, 2]])
  assert.deepEqual(particiones(7), [[2, 2, 2, 1]])
  assert.deepEqual(particiones(0), [[]])
})

test('toda partición suma las horas y la preferida es la de menos bloques', () => {
  for (let horas = 1; horas <= 9; horas++) {
    const opciones = particiones(horas)
    for (const p of opciones) assert.equal(p.reduce((a, b) => a + b, 0), horas)
    assert.deepEqual(particion(horas), opciones[0])
    assert.ok(opciones.every((p) => p.length >= opciones[0].length))
  }
})

test('particiones devuelve copias: modificarlas no altera la tabla', () => {
  particiones(4)[0].push(9)
  particion(4).push(9)
  assert.deepEqual(particiones(4), [[2, 2], [2, 1, 1]])
})

test('pesos por defecto de las reglas nuevas', () => {
  assert.equal(PESOS_POR_DEFECTO.salaComputoSinLaboratorio, 1)
  assert.equal(PESOS_POR_DEFECTO.fragmentacion, 3)
  assert.equal(PESOS_POR_DEFECTO.horarioParejo, 3)
  assert.equal(PESOS_POR_DEFECTO.mismaMateriaMismoDia, 5)
})

const materia: Materia = {
  id: 'm',
  nombre: 'Materia',
  semestre: 3,
  hc: 2,
  hl: 2,
  ht: 1,
  requiereComputo: true,
  requiereProyector: true,
}
const aula: Salon = {
  id: 'A',
  edificio: 'E45',
  tipo: 'aula',
  capacidad: 40,
  computadoras: false,
  proyector: true,
  ocupado: [],
}
const sala: Salon = {
  id: 'L',
  edificio: 'E45',
  tipo: 'computo',
  capacidad: 26,
  computadoras: true,
  proyector: true,
  ocupado: [],
}
const virtual: Salon = {
  id: 'V',
  edificio: 'Virtual',
  tipo: 'aula',
  capacidad: 0,
  computadoras: false,
  proyector: true,
  ocupado: [],
  virtual: true,
}

test('HC y HT pueden ir en sala de cómputo; solo HL la exige', () => {
  assert.ok(salonCumple(sala, materia, 'HC', 25))
  assert.ok(salonCumple(sala, materia, 'HT', 25))
  assert.ok(salonCumple(sala, materia, 'HL', 25))
  assert.ok(salonCumple(aula, materia, 'HC', 25))
  assert.ok(!salonCumple(aula, materia, 'HL', 25))
})

test('capacidad, proyector y salón virtual', () => {
  assert.ok(!salonCumple(sala, materia, 'HC', 27))
  assert.ok(!salonCumple({ ...aula, proyector: false }, materia, 'HC', 10))
  assert.ok(salonCumple(virtual, materia, 'HC', 100))
})

test('regla automática de subgrupos', () => {
  assert.equal(subgruposNecesarios(materia, 'HL', 26, [aula, sala]), 1)
  assert.equal(subgruposNecesarios(materia, 'HL', 38, [aula, sala]), 2)
  assert.equal(subgruposNecesarios(materia, 'HL', 60, [aula, sala]), null)
  assert.equal(subgruposNecesarios(materia, 'HC', 38, [aula, sala]), 1)
  // El salón virtual no cuenta para la regla.
  assert.equal(subgruposNecesarios(materia, 'HC', 38, [sala, virtual]), 2)
})
