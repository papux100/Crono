// Prueba de datos/ejemplo-mini.json.
//
// Un JSON importado pierde los tipos literales ("lun" se vuelve string), así que no se puede
// comprobar directamente con `satisfies`. En su lugar, el mismo proyecto se escribe aquí como literal
// con `satisfies Proyecto` (lo revisa `tsc -b`) y la prueba verifica que el JSON sea idéntico.
//
// Uso: npm test

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import type { Proyecto } from '../src/modelo/index.ts'

const ejemplo = {
  configuracion: {
    dias: ['lun', 'mar', 'mie', 'jue', 'vie'], horaInicio: 7, horaFin: 14,
    periodo: '2026-2', carrera: 'ISyTE', formatoExportacion: 'xlsx',
    pesos: { bloqueLargo: 50, hueco: 10, prefiereNo: 5, restriccionPreferente: 5, laboratorioAntesDeClase: 3, cambioEdificio: 0, fueraDeTurno: 10, mismaMateriaMismoDia: 5, cambioSalon: 2, salaComputoSinLaboratorio: 1, fragmentacion: 3, horarioParejo: 3 },
    algoritmo: { tipo: 'memetico', poblacion: 80, generaciones: 40, cruza: 0.8, mutacion: 0.5, busquedaLocal: 1, pasosBusquedaLocal: 200, paroSinMejora: 15, semilla: null, respetarFijas: true },
  },
  materias: [
    { id: 'discretas', nombre: 'Matemáticas Discretas', semestre: 3, hc: 2, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true },
    { id: 'programacion', nombre: 'Programación Estructurada', semestre: 3, hc: 1, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true },
  ],
  grupos: [{ id: '931', semestre: 3, alumnos: 20, turno: 'matutino', materias: ['discretas', 'programacion'] }],
  asignaciones: [
    { grupo: '931', materia: 'discretas', componente: 'HC', profesor: 'P01' },
    { grupo: '931', materia: 'programacion', componente: 'HC', profesor: 'P01' },
    { grupo: '931', materia: 'programacion', componente: 'HL', profesor: 'P02' },
  ],
  profesores: [
    { id: 'P01', ocupado: [], prefiereNo: [] },
    { id: 'P02', ocupado: [['lun', 7], ['lun', 8]], prefiereNo: [['vie', 13]] },
  ],
  salones: [
    { id: 'E45-201', edificio: 'E45', tipo: 'aula', capacidad: 40, computadoras: false, proyector: true, ocupado: [] },
    { id: 'E40-DIBA', edificio: 'E40', tipo: 'computo', capacidad: 23, computadoras: true, proyector: true, ocupado: [] },
  ],
  restricciones: [
    { id: 'hora-universitaria', nombre: 'Hora universitaria', dias: ['jue'], desde: 11, hasta: 12, tipo: 'obligatoria', aplicaA: { tipo: 'todos' } },
  ],
  horario: [
    { id: 'c1', grupo: '931', materia: 'discretas', componente: 'HC', profesor: 'P01', salon: 'E45-201', dia: 'lun', hora: 7, duracion: 2, fija: true },
    { id: 'c2', grupo: '931', materia: 'programacion', componente: 'HC', profesor: 'P01', salon: 'E45-201', dia: 'mar', hora: 7, duracion: 1, fija: false },
    { id: 'c3', grupo: '931', materia: 'programacion', componente: 'HL', profesor: 'P02', salon: 'E40-DIBA', dia: 'mie', hora: 9, duracion: 2, fija: false },
  ],
} satisfies Proyecto

const archivo = path.resolve(import.meta.dirname, '..', 'datos', 'ejemplo-mini.json')

test('ejemplo-mini.json es idéntico al literal que cumple el tipo Proyecto', () => {
  assert.deepEqual(JSON.parse(readFileSync(archivo, 'utf8')), ejemplo)
})

test('el horario cubre exactamente las horas de cada asignación', () => {
  for (const a of ejemplo.asignaciones) {
    const materia = ejemplo.materias.find((m) => m.id === a.materia)!
    const requeridas = materia[a.componente === 'HC' ? 'hc' : a.componente === 'HL' ? 'hl' : 'ht']
    const colocadas = ejemplo.horario
      .filter((c) => c.grupo === a.grupo && c.materia === a.materia && c.componente === a.componente)
      .reduce((s, c) => s + c.duracion, 0)
    assert.equal(colocadas, requeridas, `${a.materia} ${a.componente}`)
  }
})

test('tiene al menos una clase fija', () => {
  assert.ok(ejemplo.horario.some((c) => c.fija))
})
