// Pruebas de acomodar clases a mano en Horarios: bloques por asignar, elección de salón, colocar, mover,
// regresar, vista previa y que el algoritmo respete lo colocado a mano.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import { evaluarProyecto } from '../algoritmo/aptitud.ts'
import { ejecutar } from '../algoritmo/memetico.ts'
import { particion, type Clase, type Dia, type Proyecto } from '../modelo/index.ts'
import {
  aplicarMovimiento,
  bloquesPorAsignar,
  cabeEnHorario,
  cambiarSalonClase,
  colocarBloque,
  delaVista,
  elegirSalon,
  moverClase,
  regresarClase,
  salonesParaClase,
  vistaPrevia,
  type BloquePorAsignar,
} from './colocar.ts'
import { limpiarHorario } from './proyecto.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const VIRTUAL = '931-metodologia-investigacion-HT-1'
const CORTA = { poblacion: 6, generaciones: 3, tipo: 'genetico' as const }

/** El sintético con todos los profesores disponibles siempre y sin máximo por día. */
function sinDisponibilidad(p: Proyecto): Proyecto {
  return { ...p, profesores: p.profesores.map((x) => ({ ...x, ocupado: [], prefiereNo: [], maxHorasDia: undefined })) }
}

/** Marca salones como ocupados por otro programa en esa casilla. */
function ocupar(p: Proyecto, ids: string[], dia: Dia, hora: number): Proyecto {
  return { ...p, salones: p.salones.map((s) => (ids.includes(s.id) ? { ...s, ocupado: [...s.ocupado, [dia, hora]] } : s)) }
}

const bloque = (p: Proyecto, grupo: string, materia: string, componente: string, subgrupo?: number) =>
  bloquesPorAsignar(p).find((b) => b.grupo === grupo && b.materia === materia && b.componente === componente && b.subgrupo === subgrupo)!

const clase931 = (componente: 'HC' | 'HL' | 'HT', materia = 'lenguaje-c') =>
  ({ grupo: '931', materia, componente, profesor: 'P10', dia: 'lun', hora: 7, duracion: 2 }) as const

describe('bloques por asignar', () => {
  test('después de Limpiar horario: todas las horas salvo la fija, con la partición preferida y los subgrupos', () => {
    const p = sintetico()
    const conClase: Proyecto = { ...p, horario: [...p.horario, { ...p.horario[0], id: 'x', materia: 'lenguaje-c', componente: 'HC', fija: false }] }
    const limpio = limpiarHorario(conClase)
    const bloques = bloquesPorAsignar(limpio)
    expect(bloques).toEqual(bloquesPorAsignar(p))

    const materias = new Map(p.materias.map((m) => [m.id, m]))
    const horas = (m: string, c: string) => materias.get(m)![c === 'HC' ? 'hc' : c === 'HL' ? 'hl' : 'ht']
    const requeridas = p.asignaciones.reduce((s, a) => s + horas(a.materia, a.componente) * (a.subgrupos ?? 1), 0)
    expect(bloques.reduce((s, b) => s + b.duracion, 0)).toBe(requeridas - 2)

    // La fija cubre la Metodología T del 931; el taller de 4 h va en 2 + 2; los subgrupos, A y B.
    expect(bloques.some((b) => b.grupo === '931' && b.materia === 'metodologia-investigacion' && b.componente === 'HT')).toBe(false)
    const taller = bloques.filter((b) => b.grupo === '931' && b.materia === 'taller-sistema-operativo-unix')
    expect(taller.map((b) => b.duracion)).toEqual(particion(4))
    const paradigmas = bloques.filter((b) => b.grupo === '941' && b.materia === 'paradigmas-programacion' && b.componente === 'HL')
    expect(new Set(paradigmas.map((b) => b.subgrupo))).toEqual(new Set([1, 2]))
    expect(paradigmas.every((b) => b.profesor === 'P12')).toBe(true)
    expect(new Set(bloques.map((b) => b.clave)).size).toBe(bloques.length)
  })

  test('un componente a medio cubrir da solo lo que falta', () => {
    const p = sintetico()
    const b = bloque(p, '931', 'taller-sistema-operativo-unix', 'HT')
    const { proyecto } = colocarBloque(p, b, 'mar', 9)
    const resto = bloquesPorAsignar(proyecto).filter((x) => x.grupo === '931' && x.materia === 'taller-sistema-operativo-unix')
    expect(resto.map((x) => x.duracion)).toEqual([2])
  })

  test('delaVista: por grupo, por profesor, por salón todos, y "Ver todos"', () => {
    const bloques = bloquesPorAsignar(sintetico())
    expect(delaVista(bloques, { tipo: 'grupo', id: '931' }, false).every((b) => b.grupo === '931')).toBe(true)
    expect(delaVista(bloques, { tipo: 'profesor', id: 'P10' }, false).every((b) => b.profesor === 'P10')).toBe(true)
    expect(delaVista(bloques, { tipo: 'salon', id: 'E1-101' }, false)).toHaveLength(bloques.length)
    expect(delaVista(bloques, { tipo: 'grupo', id: '931' }, true)).toHaveLength(bloques.length)
    expect(delaVista(bloques, { tipo: 'grupo', id: null }, false)).toEqual([])
  })
})

describe('elegirSalon', () => {
  test('el libre más justo que cumple', () => {
    expect(elegirSalon(sintetico(), clase931('HC'))).toEqual({ salon: 'E1-101', aviso: null })
    expect(elegirSalon(sintetico(), clase931('HL'))).toEqual({ salon: 'E45-LAB ISYTE', aviso: null })
  })

  test('HC y HT prefieren un aula aunque la sala de cómputo sea más justa; cómputo solo si no hay otra libre', () => {
    const p = ocupar(sintetico(), ['E1-101'], 'lun', 7)
    // E45-LAB ISYTE (26) es más justa para 25, pero tiene computadoras: va a E45-201 (40).
    expect(elegirSalon(p, clase931('HC')).salon).toBe('E45-201')
    expect(elegirSalon(p, clase931('HT', 'taller-sistema-operativo-unix')).salon).toBe('E45-201')
    const sinAulas = ocupar(sintetico(), ['E1-101', 'E45-201', 'E45-301'], 'lun', 8)
    expect(elegirSalon(sinAulas, clase931('HC'))).toEqual({ salon: 'E45-LAB ISYTE', aviso: null })
  })

  test('ocupado: el primero que cumple, con aviso; ninguno que cumpla: el primer físico, con aviso', () => {
    const p = ocupar(sintetico(), ['E45-LAB ISYTE'], 'lun', 8)
    expect(elegirSalon(p, clase931('HL'))).toEqual({ salon: 'E45-LAB ISYTE', aviso: 'E45-LAB ISYTE está ocupado a esa hora.' })
    // Otra clase en el salón también lo ocupa.
    const conClase = colocarBloque(sintetico(), bloque(sintetico(), '931', 'organizacion-computadoras', 'HL'), 'lun', 7, 'E45-LAB ISYTE').proyecto
    expect(elegirSalon(conClase, clase931('HL')).aviso).toBe('E45-LAB ISYTE está ocupado a esa hora.')
    const grande = { ...sintetico(), grupos: sintetico().grupos.map((g) => (g.id === '931' ? { ...g, alumnos: 100 } : g)) }
    expect(elegirSalon(grande, clase931('HC'))).toEqual({ salon: 'E45-201', aviso: 'Ningún salón cumple capacidad y equipo; se usó E45-201.' })
    expect(elegirSalon({ ...sintetico(), salones: [] }, clase931('HC')).salon).toBeNull()
  })
})

describe('colocar, mover, regresar y cambiar salón', () => {
  test('colocar: clase fija con el profesor de la asignación, id único y salón elegido; no muta', () => {
    const p = sintetico()
    const antes = JSON.stringify(p)
    const b = bloque(p, '941', 'paradigmas-programacion', 'HL', 2)
    const r = colocarBloque(p, b, 'mar', 9)
    expect(r.clase).toEqual({
      id: '941-paradigmas-programacion-HL-B-m1',
      grupo: '941',
      materia: 'paradigmas-programacion',
      componente: 'HL',
      subgrupo: 2,
      profesor: 'P12',
      salon: 'E34-SALA A',
      dia: 'mar',
      hora: 9,
      duracion: b.duracion,
      fija: true,
    })
    expect(r.aviso).toBeNull()
    expect(JSON.stringify(p)).toBe(antes)
    expect(colocarBloque(r.proyecto, b, 'mie', 9).clase!.id).toBe('941-paradigmas-programacion-HL-B-m2')
    // Con salón (vista por salón), ese salón.
    expect(colocarBloque(p, b, 'mar', 9, 'E40-DIBC').clase!.salon).toBe('E40-DIBC')
    // Las horas colocadas salen de por asignar.
    const total = (x: Proyecto) => bloquesPorAsignar(x).reduce((s, y) => s + y.duracion, 0)
    expect(total(r.proyecto)).toBe(total(p) - b.duracion)
  })

  test('mover: queda fija; conserva el salón si está libre, si no elige otro con aviso; con salón, ese', () => {
    const p0 = sintetico()
    const a = colocarBloque(p0, bloque(p0, '931', 'lenguaje-c', 'HC'), 'lun', 7).proyecto
    const r1 = colocarBloque(a, bloque(a, '932', 'lenguaje-c', 'HC'), 'mar', 7)
    const id = r1.clase!.id
    expect(r1.clase!.salon).toBe('E1-101')
    const noFija = { ...r1.proyecto, horario: r1.proyecto.horario.map((c) => (c.id === id ? { ...c, fija: false } : c)) }

    const libre = moverClase(noFija, id, 'mie', 10)
    expect(libre.clase).toMatchObject({ dia: 'mie', hora: 10, salon: 'E1-101', fija: true })
    expect(libre.aviso).toBeNull()

    // A la hora de la clase del 931 en E1-101: otro salón, sin aviso porque hay libres.
    const ocupado = moverClase(noFija, id, 'lun', 7)
    expect(ocupado.clase!.salon).toBe('E45-201')
    // Con todos los que cumplen ocupados, el más justo, con el aviso.
    const lleno = ocupar(noFija, ['E45-201', 'E45-301', 'E45-LAB ISYTE'], 'lun', 7)
    expect(moverClase(lleno, id, 'lun', 7)).toMatchObject({ clase: { salon: 'E1-101' }, aviso: 'E1-101 está ocupado a esa hora.' })
    // Vista por salón.
    expect(moverClase(noFija, id, 'lun', 7, 'E45-301').clase!.salon).toBe('E45-301')
    expect(moverClase(noFija, 'no-existe', 'lun', 7).clase).toBeNull()
  })

  test('regresar la devuelve a por asignar; cambiar salón la deja fija; aplicarMovimiento', () => {
    const p = sintetico()
    const b = bloque(p, '931', 'lenguaje-c', 'HC')
    const r = aplicarMovimiento(p, { tipo: 'bloque', clave: b.clave }, 'lun', 7)!
    expect(r.clase!.dia).toBe('lun')
    const id = r.clase!.id
    expect(bloquesPorAsignar(regresarClase(r.proyecto, id))).toEqual(bloquesPorAsignar(p))
    const noFija = { ...r.proyecto, horario: r.proyecto.horario.map((c) => (c.id === id ? { ...c, fija: false } : c)) }
    expect(cambiarSalonClase(noFija, id, 'E45-301').horario.find((c) => c.id === id)).toMatchObject({ salon: 'E45-301', fija: true })
    expect(aplicarMovimiento(r.proyecto, { tipo: 'clase', id }, 'mar', 8)!.clase).toMatchObject({ dia: 'mar', hora: 8 })
    expect(aplicarMovimiento(p, { tipo: 'bloque', clave: 'no|existe' }, 'lun', 7)).toBeNull()
  })

  test('con "Fijar lo que acomodo a mano" apagado: colocar queda no fija; mover y cambiar salón conservan su estado', () => {
    const p = sintetico()
    const b = bloque(p, '931', 'lenguaje-c', 'HC')
    const colocada = colocarBloque(p, b, 'lun', 7, undefined, false)
    expect(colocada.clase!.fija).toBe(false)
    const id = colocada.clase!.id
    // No fija: sigue no fija al moverla o cambiarle el salón.
    expect(moverClase(colocada.proyecto, id, 'mar', 9, undefined, false).clase!.fija).toBe(false)
    expect(aplicarMovimiento(colocada.proyecto, { tipo: 'clase', id }, 'mar', 9, undefined, false)!.clase!.fija).toBe(false)
    expect(cambiarSalonClase(colocada.proyecto, id, 'E45-301', false).horario.find((c) => c.id === id)!.fija).toBe(false)
    // Fija: sigue fija.
    const fija = { ...colocada.proyecto, horario: colocada.proyecto.horario.map((c) => (c.id === id ? { ...c, fija: true } : c)) }
    expect(moverClase(fija, id, 'mar', 9, undefined, false).clase!.fija).toBe(true)
    expect(cambiarSalonClase(fija, id, 'E45-301', false).horario.find((c) => c.id === id)!.fija).toBe(true)
    // Con la preferencia activada (por defecto), como siempre: todo queda fijo.
    expect(aplicarMovimiento(p, { tipo: 'bloque', clave: b.clave }, 'lun', 7)!.clase!.fija).toBe(true)
    expect(moverClase(colocada.proyecto, id, 'mar', 9).clase!.fija).toBe(true)
    expect(cambiarSalonClase(colocada.proyecto, id, 'E45-301').horario.find((c) => c.id === id)!.fija).toBe(true)
  })

  test('salonesParaClase: los que cumplen, marcados libre u ocupado, más el actual', () => {
    const p = sintetico()
    const virtual = p.horario.find((c) => c.id === VIRTUAL)!
    const opciones = salonesParaClase(p, virtual)
    expect(opciones.find((o) => o.id === 'Virtual')).toEqual({ id: 'Virtual', libre: true, cumple: true })
    const r = colocarBloque(p, bloque(p, '931', 'lenguaje-c', 'HL'), 'lun', 7)
    const ocupada = colocarBloque(r.proyecto, bloque(r.proyecto, '932', 'lenguaje-c', 'HC'), 'lun', 7, 'E45-201')
    const ops = salonesParaClase(ocupada.proyecto, r.clase!)
    // HL del 931 (25 alumnos, cómputo): solo E45-LAB ISYTE cumple.
    expect(ops).toEqual([{ id: 'E45-LAB ISYTE', libre: true, cumple: true }])
    const hc = colocarBloque(ocupada.proyecto, bloque(ocupada.proyecto, '931', 'lenguaje-c', 'HC'), 'lun', 7, 'E1-101').clase!
    const opsHc = salonesParaClase(ocupada.proyecto, hc)
    expect(opsHc.find((o) => o.id === 'E45-201')).toEqual({ id: 'E45-201', libre: false, cumple: true })
    expect(opsHc.find((o) => o.id === 'E45-301')!.libre).toBe(true)
  })

  test('cabeEnHorario', () => {
    const c = sintetico().configuracion
    expect(cabeEnHorario(c, 19, 2)).toBe(true)
    expect(cabeEnHorario(c, 20, 2)).toBe(false)
    expect(cabeEnHorario(c, 6, 1)).toBe(false)
  })
})

describe('vista previa', () => {
  test('colocar un bloque de 2 h donde el grupo ya tiene clase da choque; fuera al final del día', () => {
    const p = sinDisponibilidad(sintetico())
    const taller = bloque(p, '931', 'taller-sistema-operativo-unix', 'HT')
    const mov = { tipo: 'bloque', clave: taller.clave } as const
    expect(vistaPrevia(p, mov).get('lun-7')).toBe('ok')
    // Lenguaje C L del 931: 2 h con P10 (el taller es de P06).
    const conClase = colocarBloque(p, bloque(p, '931', 'lenguaje-c', 'HL'), 'lun', 7).proyecto
    const estados = vistaPrevia(conClase, { tipo: 'bloque', clave: bloque(conClase, '931', 'taller-sistema-operativo-unix', 'HT').clave })
    expect(estados.get('lun-7')).toBe('choque')
    expect(estados.get('lun-8')).toBe('choque')
    expect(estados.get('lun-9')).toBe('ok')
    expect(estados.get('lun-19')).toBe('ok')
    expect(estados.get('lun-20')).toBe('fuera')
    // Hora universitaria (jueves de 11 a 12).
    expect(estados.get('jue-11')).toBe('choque')
    expect(estados.size).toBe(p.configuracion.dias.length * (p.configuracion.horaFin - p.configuracion.horaInicio))
  })

  test('mover una clase encima de otra del mismo profesor da choque', () => {
    const p = sinDisponibilidad(sintetico())
    // Dos asignaciones del mismo profesor en grupos distintos.
    const a = p.asignaciones.find((x) => p.asignaciones.some((y) => y.profesor === x.profesor && y.grupo !== x.grupo && !y.subgrupos) && !x.subgrupos)!
    const b = p.asignaciones.find((y) => y.profesor === a.profesor && y.grupo !== a.grupo && !y.subgrupos)!
    const de = (x: Proyecto, asig: typeof a): BloquePorAsignar => bloque(x, asig.grupo, asig.materia, asig.componente)
    const r1 = colocarBloque(p, de(p, a), 'lun', 7)
    const r2 = colocarBloque(r1.proyecto, de(r1.proyecto, b), 'mar', 7)
    const mov = { tipo: 'clase', id: r2.clase!.id } as const
    expect(vistaPrevia(r2.proyecto, mov).get('lun-7')).toBe('choque')
    // Si la otra clase fuera de otro profesor, la misma casilla está bien.
    const otro = { ...r2.proyecto, horario: r2.proyecto.horario.map((c) => (c.id === r1.clase!.id ? { ...c, profesor: null } : c)) }
    expect(vistaPrevia(otro, mov).get('lun-7')).toBe('ok')
  })
})

describe('el algoritmo respeta lo colocado a mano', () => {
  test('con respetarFijas, lo colocado no se mueve y el algoritmo completa el resto', () => {
    let p = limpiarHorario(sintetico())
    const colocadas: Clase[] = []
    const poner = (grupo: string, materia: string, componente: string, dia: Dia, hora: number) => {
      const r = colocarBloque(p, bloque(p, grupo, materia, componente), dia, hora)
      p = r.proyecto
      colocadas.push(r.clase!)
    }
    poner('931', 'lenguaje-c', 'HC', 'lun', 7)
    // La mitad del taller de 4 h.
    poner('931', 'taller-sistema-operativo-unix', 'HT', 'mar', 9)
    poner('952', 'base-datos', 'HC', 'mie', 14)
    const despues = ejecutar(p, { parametros: { ...CORTA, semilla: 2, respetarFijas: true } }).horario
    for (const c of colocadas) expect(despues.find((x) => x.id === c.id)).toEqual(c)
    expect(despues.filter((c) => c.fija).length).toBe(colocadas.length + 1)
    expect(evaluarProyecto({ ...p, horario: despues }).desglose.horasSinCubrir.cantidad).toBe(0)
  })
})
