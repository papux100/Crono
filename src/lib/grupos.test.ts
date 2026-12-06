// Pruebas de crear, editar y quitar grupos.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import { revisarDisponibilidadGrupos, validarFactibilidad } from '../algoritmo/factibilidad.ts'
import { ejecutar } from '../algoritmo/memetico.ts'
import { clase, proyectoBase } from '../algoritmo/prueba-util.ts'
import { materiasDelSemestre, subgruposNecesarios, type Proyecto, type Restriccion } from '../modelo/index.ts'
import datosSintetico from '../../datos/sintetico.json'
import {
  agregarMateriasAlGrupo,
  asignacionesDelGrupo,
  cambiarAlumnos,
  claveBase,
  compararGrupos,
  crearGrupo,
  etiquetasMateria,
  materiasFaltantes,
  materiasParaAgregar,
  quitarGrupo,
  quitarMateriaDelGrupo,
  resumenQuitarGrupo,
  resumenQuitarMateriaDelGrupo,
  semestresDisponibles,
  siguienteClave,
  turnoDeRestriccion,
  validarAlumnos,
} from './grupos.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const idsDe = (p: Proyecto, restriccion: string) => {
  const a = p.restricciones.find((r) => r.id === restriccion)!.aplicaA
  return 'ids' in a ? a.ids : []
}

describe('claves y orden', () => {
  test('931-2 va después de 931 y antes de 932; los sufijos se comparan como números', () => {
    expect(['932', '931-10', '941', '931', '931-2'].sort(compararGrupos)).toEqual(['931', '931-2', '931-10', '932', '941'])
  })

  test('clave base: 9 + semestre + turno', () => {
    expect(claveBase(3, 'matutino')).toBe('931')
    expect(claveBase(8, 'vespertino')).toBe('982')
  })

  test('siguiente clave: la primera libre de base, base-2, base-3…', () => {
    expect(siguienteClave(3, 'matutino', [])).toBe('931')
    expect(siguienteClave(3, 'matutino', ['931', '932'])).toBe('931-2')
    expect(siguienteClave(3, 'matutino', ['931', '931-2'])).toBe('931-3')
    expect(siguienteClave(3, 'matutino', ['931-2'])).toBe('931')
    expect(siguienteClave(3, 'vespertino', ['931'])).toBe('932')
  })

  test('semestres disponibles: de 3 a 8 con materias no optativas', () => {
    expect(semestresDisponibles(sintetico().materias)).toEqual([3, 4, 5, 6, 7, 8])
    const p = proyectoBase()
    p.materias.push({ ...p.materias[0], id: 'opt', semestre: 5, optativa: true }, { ...p.materias[0], id: 'dos', semestre: 2 })
    expect(semestresDisponibles(p.materias)).toEqual([3])
  })

  test('validarAlumnos', () => {
    expect(validarAlumnos('30')).toBe(30)
    for (const malo of ['', '0', '-1', '2.5', 'x']) expect(validarAlumnos(malo)).toBeNull()
  })
})

describe('turnoDeRestriccion', () => {
  const r = (ids: string[], turno?: Restriccion['turno']): Restriccion => ({
    id: 'r',
    nombre: 'R',
    dias: ['jue'],
    desde: 10,
    hasta: 11,
    tipo: 'obligatoria',
    aplicaA: { tipo: 'grupos', ids },
    ...(turno !== undefined ? { turno } : {}),
  })
  test('el campo turno manda; si no, el turno común de sus grupos', () => {
    const grupos = sintetico().grupos
    expect(turnoDeRestriccion(r(['931', '941']), grupos)).toBe('matutino')
    expect(turnoDeRestriccion(r(['932', '952']), grupos)).toBe('vespertino')
    expect(turnoDeRestriccion(r(['931', '932']), grupos)).toBeUndefined()
    expect(turnoDeRestriccion(r([], 'vespertino'), grupos)).toBe('vespertino')
    expect(turnoDeRestriccion(r([]), grupos)).toBeUndefined()
    expect(turnoDeRestriccion({ ...r([]), aplicaA: { tipo: 'todos' } }, grupos)).toBeUndefined()
    // null: no recibe grupos nuevos y no se deduce.
    expect(turnoDeRestriccion(r(['931', '941'], null), grupos)).toBeNull()
  })
})

describe('crearGrupo', () => {
  test('931-2: en orden, turno de la clave, materias del semestre, asignaciones sin profesor; no muta', () => {
    const base = sintetico()
    const copia = structuredClone(base)
    const { proyecto: p, id } = crearGrupo(base, { semestre: 3, turno: 'matutino', alumnos: 30 })
    expect(base).toEqual(copia)
    expect(id).toBe('931-2')
    expect(p.grupos.map((g) => g.id)).toEqual(['931', '931-2', '932', '941', '952', '961', '972', '982'])
    const g = p.grupos[1]
    expect(g).toEqual({ id: '931-2', semestre: 3, alumnos: 30, turno: 'matutino', materias: materiasDelSemestre(base.materias, 3) })
    const nuevas = p.asignaciones.filter((a) => a.grupo === '931-2')
    expect(nuevas).toEqual(asignacionesDelGrupo(g, base))
    expect(nuevas.length).toBeGreaterThan(0)
    expect(nuevas.every((a) => a.profesor === null)).toBe(true)
    expect(p.asignaciones.slice(0, base.asignaciones.length)).toEqual(base.asignaciones)
  })

  test('las asignaciones salen igual que en el generador del sintético (mismo orden y subgrupos)', () => {
    const p = sintetico()
    for (const g of p.grupos) {
      const delGenerador = p.asignaciones.filter((a) => a.grupo === g.id).map((a) => ({ ...a, profesor: null }))
      expect(asignacionesDelGrupo(g, p)).toEqual(delGenerador)
    }
  })

  test('subgrupos por capacidad; si ni la mitad cabe, va entero (la validación lo marca)', () => {
    const p = sintetico()
    const grande = crearGrupo(p, { semestre: 4, turno: 'matutino', alumnos: 36 }).proyecto
    const labs = grande.asignaciones.filter((a) => a.grupo === '941-2' && a.componente === 'HL')
    expect(labs.length).toBeGreaterThan(0)
    expect(labs.every((a) => a.subgrupos === 2)).toBe(true)
    const enorme = crearGrupo(p, { semestre: 4, turno: 'matutino', alumnos: 200 }).proyecto
    expect(enorme.asignaciones.filter((a) => a.grupo === '941-2').every((a) => a.subgrupos === undefined)).toBe(true)
    expect(validarFactibilidad(enorme).some((h) => h.regla === 'salonQueCumpla' && h.grupo === '941-2')).toBe(true)
  })

  test('entra a las restricciones por grupos de su turno y la restricción guarda el turno', () => {
    const { proyecto: p } = crearGrupo(sintetico(), { semestre: 3, turno: 'matutino', alumnos: 30 })
    expect(idsDe(p, 'actividades-isyte-matutino')).toEqual(['931', '941', '961', '931-2'])
    expect(p.restricciones.find((r) => r.id === 'actividades-isyte-matutino')?.turno).toBe('matutino')
    expect(idsDe(p, 'actividades-isyte-vespertino')).not.toContain('931-2')
    const { proyecto: q, id } = crearGrupo(sintetico(), { semestre: 5, turno: 'matutino', alumnos: 30 })
    expect(id).toBe('951')
    expect(idsDe(q, 'actividades-isyte-matutino')).toContain('951')
  })

  test('una corrida corta con 931-2 cubre todas sus horas', () => {
    const { proyecto: p } = crearGrupo(sintetico(), { semestre: 3, turno: 'matutino', alumnos: 30 })
    const r = ejecutar(p, { parametros: { semilla: 1, poblacion: 6, generaciones: 3, tipo: 'genetico' } })
    const evaluado = evaluarProyecto({ ...p, horario: r.horario }, { detalle: true })
    expect(evaluado.desglose.horasSinCubrir.cantidad).toBe(0)
    expect(evaluado.desglose.claseSinAsignacion.cantidad).toBe(0)
    expect(r.horario.some((c) => c.grupo === '931-2')).toBe(true)
  })
})

describe('restricción por grupos con la lista vacía', () => {
  test('no aplica a nadie en la aptitud', () => {
    const conIds = (ids: string[]) => {
      const p = proyectoBase()
      p.restricciones = p.restricciones.map((r) => (r.id === 'isyte' ? { ...r, tipo: 'obligatoria', aplicaA: { tipo: 'grupos', ids } } : r))
      p.horario = [clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mie', hora: 10, duracion: 1 })]
      return evaluarProyecto(p, { detalle: true }).desglose.restriccionObligatoria.cantidad
    }
    expect(conIds(['931'])).toBe(1)
    expect(conIds([])).toBe(0)
  })

  test('no aplica a nadie en la validación previa (igual que sin la restricción)', () => {
    const p = sintetico()
    for (const r of p.restricciones) if (r.aplicaA.tipo === 'grupos') r.aplicaA = { tipo: 'grupos', ids: [] }
    const sin = sintetico()
    sin.restricciones = sin.restricciones.filter((r) => r.aplicaA.tipo !== 'grupos')
    expect(revisarDisponibilidadGrupos(p)).toEqual(revisarDisponibilidadGrupos(sin))
    expect(validarFactibilidad(p)).toEqual(validarFactibilidad(sin))
  })

  test('un grupo nuevo vuelve a entrar a la restricción vacía de su turno; una vacía sin turno no recibe grupos', () => {
    let p = sintetico()
    for (const id of ['931', '941', '961']) p = quitarGrupo(p, id)
    expect(idsDe(p, 'actividades-isyte-matutino')).toEqual([])
    expect(p.restricciones.find((r) => r.id === 'actividades-isyte-matutino')?.turno).toBe('matutino')
    p.restricciones.push({ id: 'sin-turno', nombre: 'Sin turno', dias: ['vie'], desde: 7, hasta: 8, tipo: 'obligatoria', aplicaA: { tipo: 'grupos', ids: [] } })
    const { proyecto: q, id } = crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 25 })
    expect(id).toBe('931')
    expect(idsDe(q, 'actividades-isyte-matutino')).toEqual(['931'])
    expect(idsDe(q, 'sin-turno')).toEqual([])
  })

  test('con turno null, un grupo nuevo del mismo turno no entra y quitar un grupo conserva el null', () => {
    const p = sintetico()
    p.restricciones = p.restricciones.map((r) => (r.id === 'actividades-isyte-matutino' ? { ...r, turno: null } : r))
    const { proyecto: q } = crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 25 })
    expect(idsDe(q, 'actividades-isyte-matutino')).toEqual(['931', '941', '961'])
    const sin931 = quitarGrupo(q, '931')
    expect(idsDe(sin931, 'actividades-isyte-matutino')).toEqual(['941', '961'])
    expect(sin931.restricciones.find((r) => r.id === 'actividades-isyte-matutino')?.turno).toBeNull()
  })
})

describe('editar y quitar', () => {
  test('cambiarAlumnos no toca las asignaciones', () => {
    const base = sintetico()
    const p = cambiarAlumnos(base, '931', 40)
    expect(p.grupos.find((g) => g.id === '931')?.alumnos).toBe(40)
    expect(p.asignaciones).toBe(base.asignaciones)
  })

  test('quitar: asignaciones y clases (fijas incluidas) fuera, sin referencias; no muta', () => {
    const base = sintetico()
    const copia = structuredClone(base)
    const resumen = resumenQuitarGrupo(base, '931')
    expect(resumen.fijas).toBe(1) // la clase virtual de Metodología
    expect(resumen.restricciones.map((r) => r.id)).toEqual(['actividades-isyte-matutino'])
    const p = quitarGrupo(base, '931')
    expect(base).toEqual(copia)
    expect(p.grupos.some((g) => g.id === '931')).toBe(false)
    expect(p.asignaciones).toHaveLength(base.asignaciones.length - resumen.asignaciones)
    expect(p.horario).toHaveLength(base.horario.length - resumen.clases)
    expect(JSON.stringify(p)).not.toContain('"931"')
    expect(idsDe(p, 'actividades-isyte-matutino')).toEqual(['941', '961'])
  })
})

describe('materias de un grupo', () => {
  const MET = 'metodologia-investigacion'
  const grupoDe = (p: Proyecto, id: string) => p.grupos.find((g) => g.id === id)!
  const asignaciones = (p: Proyecto, grupo: string, materia: string) => p.asignaciones.filter((a) => a.grupo === grupo && a.materia === materia)

  test('quitar Metodología del 931: sale de su lista, sus asignaciones y sus clases (la fija incluida)', () => {
    const base = sintetico()
    const copia = structuredClone(base)
    // Una clase no fija más, para contar las dos clases.
    base.horario.push({ ...base.horario.find((c) => c.materia === MET)!, id: 'met-c', componente: 'HC', dia: 'mar', hora: 9, duracion: 1, salon: 'E45-301', fija: false })
    expect(resumenQuitarMateriaDelGrupo(base, '931', MET)).toEqual({ asignaciones: 2, clases: 2, fijas: 1 })
    const p = quitarMateriaDelGrupo(base, '931', MET)
    expect(grupoDe(p, '931').materias).not.toContain(MET)
    expect(asignaciones(p, '931', MET)).toEqual([])
    expect(p.horario.some((c) => c.grupo === '931' && c.materia === MET)).toBe(false)
    // Los demás grupos y el catálogo no cambian.
    expect(p.grupos.filter((g) => g.id !== '931')).toEqual(base.grupos.filter((g) => g.id !== '931'))
    expect(p.asignaciones.filter((a) => a.grupo !== '931' || a.materia !== MET)).toEqual(base.asignaciones.filter((a) => a.grupo !== '931' || a.materia !== MET))
    expect(p.materias).toBe(base.materias)
    // No muta.
    expect(sintetico()).toEqual(copia)
    expect(grupoDe(base, '931').materias).toContain(MET)
    const evaluado = evaluarProyecto(p, { detalle: true })
    expect(evaluado.desglose.claseSinAsignacion.cantidad).toBe(0)
    expect((evaluado.violaciones ?? []).some((v) => v.regla === 'horasSinCubrir' && v.materia === MET)).toBe(false)
  })

  test('agregar Metodología al 932: entra al final, con HC y HT sin profesor', () => {
    const base = sintetico()
    const p = agregarMateriasAlGrupo(base, '932', [MET])
    expect(grupoDe(p, '932').materias.at(-1)).toBe(MET)
    expect(asignaciones(p, '932', MET)).toEqual([
      { grupo: '932', materia: MET, componente: 'HC', profesor: null },
      { grupo: '932', materia: MET, componente: 'HT', profesor: null },
    ])
    expect(grupoDe(base, '932').materias).not.toContain(MET)
    // No duplica ni acepta ids desconocidos.
    expect(agregarMateriasAlGrupo(p, '932', [MET, 'no-existe'])).toBe(p)
    expect(agregarMateriasAlGrupo(base, '932', [MET, MET]).asignaciones.length).toBe(p.asignaciones.length)
  })

  test('un laboratorio de otro semestre en un grupo grande lleva los subgrupos de la regla de capacidad', () => {
    const base = sintetico()
    const lenguajeC = base.materias.find((m) => m.id === 'lenguaje-c')!
    const g = grupoDe(base, '952')
    const p = agregarMateriasAlGrupo(base, '952', ['lenguaje-c'])
    const hl = asignaciones(p, '952', 'lenguaje-c').find((a) => a.componente === 'HL')!
    expect(hl.subgrupos ?? 1).toBe(subgruposNecesarios(lenguajeC, 'HL', g.alumnos, base.salones))
    expect(etiquetasMateria(lenguajeC, g)).toEqual(['de 3.º'])
  })

  test('materias para agregar: su semestre primero, luego los demás en orden, optativas al final', () => {
    const base = sintetico()
    base.materias.push({ ...base.materias[0], id: 'opt-3', nombre: 'Optativa 3', semestre: 3, optativa: true })
    base.materias.push({ ...base.materias[0], id: 'opt-5', nombre: 'Optativa 5', semestre: 5, optativa: true })
    const secciones = materiasParaAgregar(base, grupoDe(base, '932'))
    expect(secciones.map((s) => s.semestre)).toEqual([3, 4, 5, 6, 7, 8])
    expect(secciones[0].materias.map((m) => m.id)).toEqual([MET, 'opt-3'])
    expect(secciones[2].materias.at(-1)!.id).toBe('opt-5')
    // Nada del 931 en su propia sección: ya las lleva todas.
    expect(materiasParaAgregar(base, grupoDe(base, '931'))[0].materias.map((m) => m.id)).toEqual(['opt-3'])
    const opt5 = base.materias.find((m) => m.id === 'opt-5')!
    expect(etiquetasMateria(opt5, grupoDe(base, '952'))).toEqual(['optativa'])
    expect(etiquetasMateria(opt5, grupoDe(base, '931'))).toEqual(['optativa', 'de 5.º'])
  })

  test('materias faltantes: obligatorias de su semestre que no lleva', () => {
    const base = sintetico()
    expect(materiasFaltantes(base, grupoDe(base, '932')).map((m) => m.id)).toEqual([MET])
    expect(materiasFaltantes(base, grupoDe(base, '931'))).toEqual([])
    const sinMet = quitarMateriaDelGrupo(base, '931', MET)
    expect(materiasFaltantes(sinMet, grupoDe(sinMet, '931')).map((m) => m.id)).toEqual([MET])
  })

  test('crear un grupo con una materia desmarcada', () => {
    const base = sintetico()
    const todas = materiasDelSemestre(base.materias, 3)
    const { proyecto: p, id } = crearGrupo(base, { semestre: 3, turno: 'matutino', alumnos: 25, materias: todas.filter((m) => m !== MET) })
    expect(grupoDe(p, id).materias).toEqual(todas.filter((m) => m !== MET))
    expect(asignaciones(p, id, MET)).toEqual([])
    // En el orden del catálogo aunque lleguen desordenadas, y sin materias también se puede.
    expect(grupoDe(crearGrupo(base, { semestre: 3, turno: 'matutino', alumnos: 25, materias: [...todas].reverse() }).proyecto, '931-2').materias).toEqual(todas)
    const vacio = crearGrupo(base, { semestre: 3, turno: 'matutino', alumnos: 25, materias: [] })
    expect(grupoDe(vacio.proyecto, vacio.id).materias).toEqual([])
    expect(vacio.proyecto.asignaciones.some((a) => a.grupo === vacio.id)).toBe(false)
  })

  test('una corrida corta con el 931 sin Metodología cubre sus horas y no la programa', () => {
    const p = quitarMateriaDelGrupo(sintetico(), '931', MET)
    const r = ejecutar(p, { parametros: { semilla: 1, poblacion: 6, generaciones: 3, tipo: 'genetico' } })
    const evaluado = evaluarProyecto({ ...p, horario: r.horario }, { detalle: true })
    expect(evaluado.desglose.horasSinCubrir.cantidad).toBe(0)
    expect(evaluado.desglose.claseSinAsignacion.cantidad).toBe(0)
    expect(r.horario.some((c) => c.grupo === '931' && c.materia === MET)).toBe(false)
  })
})
