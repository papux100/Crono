// Pruebas del mapa curricular: id generado, validación y propagación de los cambios de materias a los
// grupos, asignaciones, clases y `Profesor.materias`.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import { ejecutar } from '../algoritmo/memetico.ts'
import type { Clase, Proyecto } from '../modelo/index.ts'
import { quitarMateriaDelGrupo } from './grupos.ts'
import {
  agregarMateria,
  columnasVacias,
  editarMateria,
  efectoVacio,
  idDeMateria,
  moverMateria,
  puedeQuitarSemestre,
  quitarMateria,
  quitarSemestre,
  reordenarColumnas,
  semestresDelMapa,
  siguienteSemestre,
  textoEfecto,
  textoEfectoPorGrupo,
  validarMateria,
  type DatosMateria,
} from './materias.ts'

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
      'Se quita de 931: 2 asignaciones y 1 clase (1 fija).',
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
      'Cambian sus horas en 931 y 932: se borran 2 asignaciones y 1 clase (1 fija), y se quita 1 clase no fija para volver a programarlas, con el mismo profesor.',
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

  test('en la misma edición, un componente a 0 (HL de 2 a 0) y otro con otro número (HT de 2 a 3) se cuentan por separado', () => {
    const p = sintetico()
    const profesorHT = asignacionesDe(p, '931', 'lenguaje-c').find((a) => a.componente === 'HT')!.profesor
    p.horario.push(
      clase({ id: 'l1', grupo: '931', materia: 'lenguaje-c', componente: 'HL', duracion: 2 }),
      clase({ id: 'l2', grupo: '932', materia: 'lenguaje-c', componente: 'HL', duracion: 2, fija: true }),
      clase({ id: 't1', grupo: '931', materia: 'lenguaje-c', componente: 'HT' }),
      clase({ id: 't2', grupo: '931', materia: 'lenguaje-c', componente: 'HT', fija: true }),
      clase({ id: 't3', grupo: '932', materia: 'lenguaje-c', componente: 'HT', duracion: 2 }),
    )
    const { proyecto, efecto } = editarMateria(p, 'lenguaje-c', { hl: 0, ht: 3 })
    // HL: se borra la asignación con sus clases (la fija también). HT: conserva el profesor, salen sus no fijas y la fija se queda.
    expect(asignacionesDe(proyecto, '931', 'lenguaje-c').map((a) => a.componente)).toEqual(['HC', 'HT'])
    expect(asignacionesDe(proyecto, '931', 'lenguaje-c').find((a) => a.componente === 'HT')!.profesor).toBe(profesorHT)
    expect(proyecto.horario.map((c) => c.id).filter((x) => ['l1', 'l2', 't1', 't2', 't3'].includes(x))).toEqual(['t2'])
    const cuenta = (g: string) => {
      const c = efecto.cambios.find((x) => x.grupo === g)!
      return [c.tipo, c.asignacionesBorradas, c.clasesQuitadas, c.fijasQuitadas, c.clasesReprogramadas, c.fijasQueExceden]
    }
    expect(cuenta('931')).toEqual(['horas', 1, 1, 0, 1, []])
    expect(cuenta('932')).toEqual(['horas', 1, 1, 1, 1, []])
    expect(textoEfecto(efecto, proyecto)).toEqual([
      'Cambian sus horas en 931 y 932: se borran 2 asignaciones y 2 clases (1 fija), y se quitan 2 clases no fijas para volver a programarlas, con el mismo profesor.',
    ])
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

describe('mover materias y semestres', () => {
  const delSemestre = (p: Proyecto, s: number) => p.materias.filter((m) => m.semestre === s && !m.optativa).map((m) => m.id)

  test('mover una materia: sale de los grupos del semestre anterior y entra a los del nuevo', () => {
    const p = sintetico()
    const id = delSemestre(p, 6)[0]
    const { proyecto, efecto } = moverMateria(p, id, 7)
    expect(proyecto.grupos.find((g) => g.id === '961')!.materias).not.toContain(id)
    expect(proyecto.grupos.find((g) => g.id === '972')!.materias).toContain(id)
    expect(proyecto.asignaciones.filter((a) => a.materia === id).every((a) => a.grupo === '972' && a.profesor === null)).toBe(true)
    const lineas = textoEfecto(efecto, p)
    expect(lineas[0]).toMatch(/^Se agrega a 972 sin profesor \(\d+ asignaciones?\)\.$/)
    expect(lineas[1]).toMatch(/^Se quita de 961: \d+ asignaciones?\.$/)
  })

  test('siguienteSemestre y puedeQuitarSemestre', () => {
    expect(siguienteSemestre([3, 4, 5, 6, 7, 8])).toBe(9)
    expect(siguienteSemestre([3, 9])).toBeNull()
    expect(siguienteSemestre([])).toBe(3)
    expect(puedeQuitarSemestre(sintetico(), 8)).toBe(false)
    expect(puedeQuitarSemestre(sintetico(), 9)).toBe(true)
  })

  test('quitar un semestre sin grupos borra sus materias (también de grupos que las agregaron a mano)', () => {
    const p = agregarMateria(sintetico(), nueva({ semestre: 9 })).proyecto
    p.grupos.find((g) => g.id === '982')!.materias.push('computacion-cuantica')
    p.asignaciones.push({ grupo: '982', materia: 'computacion-cuantica', componente: 'HC', profesor: null })
    const { proyecto, efecto, materias } = quitarSemestre(p, 9)
    expect(materias.map((m) => m.id)).toEqual(['computacion-cuantica'])
    expect(semestresDelMapa(proyecto)).toEqual([3, 4, 5, 6, 7, 8])
    expect(JSON.stringify(proyecto)).not.toContain('computacion-cuantica')
    expect(textoEfecto(efecto, p)).toEqual(['Se quita de 982: 1 asignación.'])
  })

  test('intercambiar columnas vecinas: las materias cambian de semestre y los grupos reciben las de su semestre', () => {
    const p = sintetico()
    p.restricciones.push({ id: 'sem3', nombre: 'Solo 3.º', dias: ['vie'], desde: 7, hasta: 8, tipo: 'obligatoria', aplicaA: { tipo: 'semestres', ids: [3] } })
    const tercero = delSemestre(p, 3)
    const cuarto = delSemestre(p, 4)
    const columnas = semestresDelMapa(p)
    const { proyecto, efecto } = reordenarColumnas(p, columnas, 0, 1)
    expect(delSemestre(proyecto, 4)).toEqual(tercero)
    expect(delSemestre(proyecto, 3)).toEqual(cuarto)
    expect(proyecto.grupos.map((g) => [g.id, g.semestre])).toEqual(p.grupos.map((g) => [g.id, g.semestre]))
    expect(proyecto.grupos.find((g) => g.id === '931')!.materias).toEqual(cuarto)
    expect(proyecto.grupos.find((g) => g.id === '941')!.materias.sort()).toEqual([...tercero].sort())
    expect(proyecto.restricciones.find((r) => r.id === 'sem3')!.aplicaA).toEqual({ tipo: 'semestres', ids: [3] })
    expect(proyecto.horario.some((c) => c.grupo === '931' && tercero.includes(c.materia))).toBe(false)
    const lineas = textoEfectoPorGrupo(efecto, p)
    expect(lineas.map((l) => l.split(':')[0])).toEqual(['931', '932', '941'])
    const n931 = p.asignaciones.filter((a) => a.grupo === '931').length
    expect(lineas[0]).toMatch(new RegExp(`^931: salen .+ \\(${n931} asignaciones y 1 clase, 1 fija\\); entran .+ sin profesor \\(\\d+ asignaciones\\)\\.$`))
  })

  test('llevar una columna lejos recorre las de en medio', () => {
    const p = sintetico()
    const antes = new Map([4, 5, 6, 7].map((s) => [s, delSemestre(p, s)]))
    const { proyecto, nuevoSemestre } = reordenarColumnas(p, [3, 4, 5, 6, 7, 8], 1, 4)
    expect([...nuevoSemestre]).toEqual([
      [3, 3],
      [5, 4],
      [6, 5],
      [7, 6],
      [4, 7],
      [8, 8],
    ])
    expect(delSemestre(proyecto, 4)).toEqual(antes.get(5))
    expect(delSemestre(proyecto, 5)).toEqual(antes.get(6))
    expect(delSemestre(proyecto, 6)).toEqual(antes.get(7))
    expect(delSemestre(proyecto, 7)).toEqual(antes.get(4))
  })

  test('optativas y materias agregadas a mano: la optativa se mueve con su columna sin entrar a grupos; la agregada a mano se queda', () => {
    const p = agregarMateria(sintetico(), nueva({ optativa: true })).proyecto
    p.grupos.find((g) => g.id === '931')!.materias.push('base-datos')
    const { proyecto } = reordenarColumnas(p, semestresDelMapa(p), 0, 1)
    expect(proyecto.materias.find((m) => m.id === 'computacion-cuantica')!.semestre).toBe(4)
    expect(proyecto.grupos.some((g) => g.materias.includes('computacion-cuantica'))).toBe(false)
    expect(proyecto.grupos.find((g) => g.id === '931')!.materias).toContain('base-datos')
  })

  test('una columna vacía se puede mover y queda registrada como vacía', () => {
    const p = sintetico()
    const columnas = [3, 4, 5, 6, 7, 8, 9]
    const { proyecto } = reordenarColumnas(p, columnas, 6, 5)
    expect(columnasVacias(proyecto, columnas)).toEqual([]) // el 8 tiene al 982, aunque se quede sin materias
    expect(delSemestre(proyecto, 9)).toEqual(delSemestre(p, 8))
    expect(proyecto.grupos.find((g) => g.id === '982')!.materias).toEqual([])
  })
})

describe('materia quitada a mano de un grupo', () => {
  const MET = 'metodologia-investigacion'
  const sinMet = () => quitarMateriaDelGrupo(sintetico(), '931', MET)
  const lleva = (p: Proyecto, grupo: string) => p.grupos.find((g) => g.id === grupo)!.materias.includes(MET)

  test('editar sus horas, su nombre o su proyector no la regresa al 931 ni la agrega al 932', () => {
    for (const cambios of [{ hc: 2 }, { hl: 2, requiereComputo: true }, { nombre: 'Metodología' }, { requiereProyector: false }]) {
      const { proyecto, efecto } = editarMateria(sinMet(), MET, cambios)
      expect(lleva(proyecto, '931')).toBe(false)
      expect(lleva(proyecto, '932')).toBe(false)
      expect(asignacionesDe(proyecto, '931', MET)).toEqual([])
      expect(efecto.cambios.some((c) => c.grupo === '931' || c.grupo === '932')).toBe(false)
    }
  })

  test('sí entra si deja de estar por semestre y vuelve a estarlo', () => {
    // Moverla a 4.º y de regreso a 3.º.
    const ida = moverMateria(sinMet(), MET, 4).proyecto
    expect(lleva(ida, '931')).toBe(false)
    const vuelta = moverMateria(ida, MET, 3).proyecto
    expect(lleva(vuelta, '931')).toBe(true)
    expect(lleva(vuelta, '932')).toBe(true)
    expect(asignacionesDe(vuelta, '931', MET).every((a) => a.profesor === null)).toBe(true)
    // Hacerla optativa y luego obligatoria.
    const optativa = editarMateria(sinMet(), MET, { optativa: true }).proyecto
    expect(lleva(optativa, '931')).toBe(false)
    const obligatoria = editarMateria(optativa, MET, { optativa: false }).proyecto
    expect(lleva(obligatoria, '931')).toBe(true)
    expect(lleva(obligatoria, '932')).toBe(true)
  })
})
