// Pruebas del mapa curricular: id generado, validación y propagación de los cambios de materias a los
// grupos, asignaciones, clases y `Profesor.materias`.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import { ejecutar } from '../algoritmo/memetico.ts'
import type { Clase, Proyecto } from '../modelo/index.ts'
import { agregarMateria, editarMateria, efectoVacio, idDeMateria, quitarMateria, textoEfecto, validarMateria, type DatosMateria } from './materias.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const nueva = (cambios: Partial<DatosMateria> = {}): DatosMateria => ({
  nombre: 'Computación Cuántica',
  semestre: 3,
  hc: 2,
  hl: 2,
  ht: 0,
  requiereComputo: true,
  requiereProyector: true,
  ...cambios,
})
const asignacionesDe = (p: Proyecto, grupo: string, materia: string) => p.asignaciones.filter((a) => a.grupo === grupo && a.materia === materia)
const clase = (c: Partial<Clase> & Pick<Clase, 'id' | 'grupo' | 'materia' | 'componente'>): Clase => ({
  profesor: null,
  salon: 'E45-301',
  dia: 'mar',
  hora: 9,
  duracion: 1,
  fija: false,
  ...c,
})

describe('idDeMateria y validarMateria', () => {
  test('slug sin acentos, único sin distinguir mayúsculas', () => {
    expect(idDeMateria('Bases de Datos Avanzadas', [])).toBe('bases-de-datos-avanzadas')
    expect(idDeMateria(' Cómputo  Bioinspirado! ', ['COMPUTO-BIOINSPIRADO'])).toBe('computo-bioinspirado-2')
    expect(idDeMateria('Ñoño', ['nono', 'nono-2'])).toBe('nono-3')
    expect(idDeMateria('¡¿?!', [])).toBe('materia')
  })

  test('nombre no vacío, horas enteras de 0 a 20 y al menos una', () => {
    expect(validarMateria({ nombre: 'X', hc: '2', hl: '0', ht: '0' })).toEqual({})
    expect(Object.keys(validarMateria({ nombre: ' ', hc: '2', hl: '-1', ht: '1.5' })).sort()).toEqual(['hl', 'ht', 'nombre'])
    expect(validarMateria({ nombre: 'X', hc: '0', hl: '0', ht: '0' }).horas).toBeDefined()
    expect(validarMateria({ nombre: 'X', hc: '21', hl: '', ht: '0' })).toHaveProperty('hc')
  })
})

describe('agregarMateria', () => {
  test('no optativa: entra a los grupos de su semestre sin profesor; los demás no cambian; no muta', () => {
    const p = sintetico()
    const { proyecto, efecto, id } = agregarMateria(p, nueva())
    expect(id).toBe('computacion-cuantica')
    expect(proyecto.materias.at(-1)).toEqual({ id, ...nueva() })
    for (const g of ['931', '932']) {
      expect(proyecto.grupos.find((x) => x.id === g)!.materias.at(-1)).toBe(id)
      expect(asignacionesDe(proyecto, g, id).map((a) => [a.componente, a.profesor])).toEqual([
        ['HC', null],
        ['HL', null],
      ])
    }
    expect(proyecto.grupos.filter((g) => g.semestre !== 3)).toEqual(p.grupos.filter((g) => g.semestre !== 3))
    expect(textoEfecto(efecto, proyecto)).toEqual(['Se agrega a 931 y 932 sin profesor (4 asignaciones).'])
    expect(p.materias).toHaveLength(45)
  })

  test('los subgrupos salen de la capacidad: el laboratorio del 941 (36 alumnos) va en A y B', () => {
    const { proyecto, id } = agregarMateria(sintetico(), nueva({ semestre: 4 }))
    expect(asignacionesDe(proyecto, '941', id).find((a) => a.componente === 'HL')!.subgrupos).toBe(2)
    expect(asignacionesDe(proyecto, '941', id).find((a) => a.componente === 'HC')!.subgrupos).toBeUndefined()
  })

  test('optativa o semestre sin grupos: no cambia ningún grupo', () => {
    for (const datos of [nueva({ optativa: true }), nueva({ semestre: 9 })]) {
      const { proyecto, efecto } = agregarMateria(sintetico(), datos)
      expect(efectoVacio(efecto)).toBe(true)
      expect(proyecto.grupos).toEqual(sintetico().grupos)
      expect(textoEfecto(efecto, proyecto)).toEqual(['No cambia ningún grupo.'])
    }
  })

  test('una corrida corta con la materia nueva cubre sus horas', () => {
    const { proyecto, id } = agregarMateria(sintetico(), nueva({ semestre: 8, hl: 0 }))
    const horario = ejecutar(proyecto, { parametros: { poblacion: 6, generaciones: 3, tipo: 'genetico', semilla: 1 } }).horario
    expect(evaluarProyecto({ ...proyecto, horario }).desglose.horasSinCubrir.cantidad).toBe(0)
    expect(horario.filter((c) => c.materia === id).reduce((s, c) => s + c.duracion, 0)).toBe(2)
  })
})

describe('quitarMateria', () => {
  test('sale de grupos, asignaciones, clases (fijas incluidas) y Profesor.materias; avisa si un profesor queda sin materias', () => {
    const p = sintetico()
    p.profesores[2] = { ...p.profesores[2], materias: ['metodologia-investigacion'] }
    p.profesores[3] = { ...p.profesores[3], materias: ['metodologia-investigacion', 'base-datos'] }
    const { proyecto, efecto } = quitarMateria(p, 'metodologia-investigacion')
    expect(proyecto.materias.some((m) => m.id === 'metodologia-investigacion')).toBe(false)
    expect(proyecto.grupos.some((g) => g.materias.includes('metodologia-investigacion'))).toBe(false)
    expect(proyecto.asignaciones.some((a) => a.materia === 'metodologia-investigacion')).toBe(false)
    expect(proyecto.horario.some((c) => c.materia === 'metodologia-investigacion')).toBe(false)
    expect(proyecto.profesores[2].materias).toEqual([])
    expect(proyecto.profesores[3].materias).toEqual(['base-datos'])
    expect(textoEfecto(efecto, p)).toEqual([
      'Se quita de 931: 2 asignaciones y 1 clase, 1 fija.',
      `${p.profesores[2].id} queda sin materias que pueda impartir.`,
    ])
    expect(JSON.stringify(proyecto)).not.toContain('metodologia-investigacion')
  })

  test('el aviso del profesor usa su nombre', () => {
    const p = sintetico()
    p.profesores[0] = { ...p.profesores[0], nombre: 'Ana', materias: ['base-datos'] }
    expect(textoEfecto(quitarMateria(p, 'base-datos').efecto, p).at(-1)).toBe(`${p.profesores[0].id} · Ana queda sin materias que pueda impartir.`)
  })
})

describe('editarMateria', () => {
  test('renombrar conserva el id, las asignaciones, las clases y Profesor.materias', () => {
    const p = sintetico()
    p.profesores[0] = { ...p.profesores[0], materias: ['metodologia-investigacion'] }
    const { proyecto, efecto } = editarMateria(p, 'metodologia-investigacion', { nombre: 'Metodología' })
    expect(proyecto.materias.find((m) => m.id === 'metodologia-investigacion')!.nombre).toBe('Metodología')
    expect(proyecto.asignaciones).toEqual(p.asignaciones)
    expect(proyecto.horario).toEqual(p.horario)
    expect(proyecto.grupos).toEqual(p.grupos)
    expect(proyecto.profesores[0].materias).toEqual(['metodologia-investigacion'])
    expect(efectoVacio(efecto)).toBe(true)
    // Aunque los cambios traigan otro id, el id no cambia.
    expect(editarMateria(p, 'metodologia-investigacion', { id: 'otra' } as never).proyecto.materias.some((m) => m.id === 'otra')).toBe(false)
  })

  test('horas: de 0 a más crea la asignación; a 0 la borra con sus clases; otro número conserva el profesor y quita las no fijas', () => {
    const p = sintetico()
    const profesorHL = asignacionesDe(p, '931', 'lenguaje-c').find((a) => a.componente === 'HL')!.profesor
    p.horario.push(
      clase({ id: 'c1', grupo: '931', materia: 'lenguaje-c', componente: 'HC', fija: true }),
      clase({ id: 'l1', grupo: '931', materia: 'lenguaje-c', componente: 'HL', duracion: 2 }),
      clase({ id: 'l2', grupo: '932', materia: 'lenguaje-c', componente: 'HL', duracion: 2, fija: true }),
    )
    // lenguaje-c: 1/2/2 → 0/3/2; base-datos 2/2/0 → 2/2/1.
    const r1 = editarMateria(p, 'lenguaje-c', { hc: 0, hl: 3 })
    expect(asignacionesDe(r1.proyecto, '931', 'lenguaje-c').map((a) => a.componente)).toEqual(['HT', 'HL'])
    expect(asignacionesDe(r1.proyecto, '931', 'lenguaje-c').find((a) => a.componente === 'HL')!.profesor).toBe(profesorHL)
    expect(r1.proyecto.horario.map((c) => c.id).filter((x) => ['c1', 'l1', 'l2'].includes(x))).toEqual(['l2'])
    expect(textoEfecto(r1.efecto, r1.proyecto)).toEqual([
      'Cambian sus horas en 931 y 932: se borran 2 asignaciones y 1 clase, 1 fija y se quita 1 clase no fija para volver a programarlas, con el mismo profesor.',
    ])
    const r2 = editarMateria(p, 'base-datos', { ht: 1 })
    expect(asignacionesDe(r2.proyecto, '952', 'base-datos').find((a) => a.componente === 'HT')).toEqual({
      grupo: '952',
      materia: 'base-datos',
      componente: 'HT',
      profesor: null,
    })
    expect(textoEfecto(r2.efecto, r2.proyecto)).toEqual(['Cambian sus horas en 952: se crea 1 asignación sin profesor.'])
  })

  test('si las fijas pasan de las horas nuevas, no se tocan y se avisa', () => {
    const p = sintetico()
    p.horario.push(clase({ id: 'l2', grupo: '932', materia: 'lenguaje-c', componente: 'HL', duracion: 2, fija: true }))
    const { proyecto, efecto } = editarMateria(p, 'lenguaje-c', { hl: 1 })
    expect(proyecto.horario.some((c) => c.id === 'l2')).toBe(true)
    expect(textoEfecto(efecto, proyecto)).toContain(
      'Las clases fijas de 932 · Lenguaje C L suman más horas que las nuevas: no se tocan y la evaluación marcará las horas de más.',
    )
  })

  test('optativa: al pasar a optativa los grupos la conservan; al dejar de serlo entra a los de su semestre', () => {
    const p = sintetico()
    const aOptativa = editarMateria(p, 'metodologia-investigacion', { optativa: true })
    expect(aOptativa.proyecto.grupos).toEqual(p.grupos)
    expect(efectoVacio(aOptativa.efecto)).toBe(true)
    const deVuelta = editarMateria(aOptativa.proyecto, 'metodologia-investigacion', { optativa: false })
    expect(textoEfecto(deVuelta.efecto, deVuelta.proyecto)).toEqual(['Se agrega a 932 sin profesor (2 asignaciones).'])
    expect('optativa' in deVuelta.proyecto.materias.find((m) => m.id === 'metodologia-investigacion')!).toBe(false)
  })

  test('las materias agregadas a mano se respetan: el cambio de horas sí les llega, una materia nueva de otro semestre no', () => {
    const p = sintetico()
    const g931 = p.grupos.find((g) => g.id === '931')!
    g931.materias.push('base-datos')
    p.asignaciones.push({ grupo: '931', materia: 'base-datos', componente: 'HC', profesor: null }, { grupo: '931', materia: 'base-datos', componente: 'HL', profesor: null })
    const horas = editarMateria(p, 'base-datos', { ht: 1 })
    expect(textoEfecto(horas.efecto, horas.proyecto)).toEqual(['Cambian sus horas en 931 y 952: se crean 2 asignaciones sin profesor.'])
    const otra = agregarMateria(p, nueva({ semestre: 5 }))
    expect(otra.proyecto.grupos.find((g) => g.id === '931')!.materias).toEqual(g931.materias)
    expect(textoEfecto(otra.efecto, otra.proyecto)).toEqual(['Se agrega a 952 sin profesor (2 asignaciones).'])
  })
})
