// Pruebas del texto de las tarjetas de la cuadrícula: el profesor con nombre se muestra solo por su
// nombre; el id va en el title ("P02 · Ana").
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import type { Proyecto } from '../modelo/index.ts'
import { cambiarNombreProfesor } from './profesores.ts'
import { armarVista } from './vista.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
// La clase fija del sintético: 931 Metodología de la Investigación T, en Virtual, con P02.
const VIRTUAL = '931-metodologia-investigacion-HT-1'
const tarjeta = (p: Proyecto, tipo: 'grupo' | 'profesor' | 'salon', id: string) => armarVista(p, tipo, id, new Set()).bloques.find((b) => b.id === VIRTUAL)!

describe('tarjetas con el nombre del profesor', () => {
  test('con nombre: la tarjeta lleva solo el nombre y el title el id con el nombre', () => {
    const p = cambiarNombreProfesor(sintetico(), 'P02', 'Ana')
    expect(tarjeta(p, 'grupo', '931')).toMatchObject({ detalle: 'Virtual · Ana', detalleCompleto: 'Virtual · P02 · Ana' })
    expect(tarjeta(p, 'salon', 'Virtual')).toMatchObject({ detalle: '931 · Ana', detalleCompleto: '931 · P02 · Ana' })
    // En la vista por profesor no sale el profesor.
    expect(tarjeta(p, 'profesor', 'P02')).toMatchObject({ detalle: '931 · Virtual', detalleCompleto: '931 · Virtual' })
  })

  test('sin nombre: el id, igual en la tarjeta y en el title', () => {
    const p = sintetico()
    expect(tarjeta(p, 'grupo', '931')).toMatchObject({ detalle: 'Virtual · P02', detalleCompleto: 'Virtual · P02' })
  })
})
