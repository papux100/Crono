// Pruebas de la función de aptitud con horarios hechos a mano sobre `proyectoBase()`.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { compararAptitud, evaluar, type ResultadoAptitud } from './aptitud.ts'
import { prepararIndice } from './indice.ts'
import { REGLAS } from './reglas.ts'
import { cantidad, cantidadDe, clase, evaluarCon, proyectoBase } from './prueba-util.ts'

// ---------------------------------------------------------------------------
// Reglas duras
// ---------------------------------------------------------------------------

describe('fuera de horario', () => {
  test('pasar de las 21, empezar antes de las 7 o caer en un día inactivo', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mar', hora: 20, duracion: 2 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'mie', hora: 6, duracion: 1 }),
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'sab', hora: 9, duracion: 2 }),
    ])
    expect(cantidad(r, 'fueraDeHorario')).toBe(1 + 1 + 2)
  })

  test('una clase fija en salón virtual queda exenta; si no es fija, no', () => {
    const fija = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 21, duracion: 2, salon: 'Virtual', fija: true }),
    ])
    expect(cantidad(fija, 'fueraDeHorario')).toBe(0)
    const movible = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 21, duracion: 2, salon: 'Virtual' }),
    ])
    expect(cantidad(movible, 'fueraDeHorario')).toBe(2)
  })
})

describe('restricciones obligatorias', () => {
  test('para todos', () => {
    const r = evaluarCon([clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'jue', hora: 10, duracion: 2 })])
    expect(cantidad(r, 'restriccionObligatoria')).toBe(1)
  })

  test('por semestre', () => {
    const r = evaluarCon([clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'lun', hora: 19, duracion: 2 })])
    expect(cantidad(r, 'restriccionObligatoria')).toBe(1)
  })

  test('por profesor: solo a P02, no a P01', () => {
    const r = evaluarCon([
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'mar', hora: 15, duracion: 1 }), // P02
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mar', hora: 15, duracion: 1 }), // P01
    ])
    expect(cantidad(r, 'restriccionObligatoria')).toBe(1)
  })

  test('por salón: solo en LAB', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'vie', hora: 19, duracion: 1, salon: 'LAB' }),
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'vie', hora: 19, duracion: 1, salon: 'AULA' }),
    ])
    expect(cantidad(r, 'restriccionObligatoria')).toBe(1)
  })
})

describe('horas sin cubrir', () => {
  test('faltan y sobran horas', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 9, duracion: 2 }),
    ])
    expect(cantidadDe(r, 'horasSinCubrir', { grupo: '931', materia: 'mat', componente: 'HC' })).toBe(1)
    expect(cantidadDe(r, 'horasSinCubrir', { grupo: '931', materia: 'mat', componente: 'HT' })).toBe(1)
    // Lo que no se programó cuenta completo: prog HC (2), prog HL A y B (2 + 2), bd A y B (2 + 2),
    // tres (3), red (4), cinco (5) y 932 mat HC (2) y HT (1).
    expect(cantidad(r, 'horasSinCubrir')).toBe(2 + 25)
  })

  test('cada subgrupo se cubre por separado', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
    ])
    expect(cantidadDe(r, 'horasSinCubrir', { materia: 'prog', componente: 'HL', subgrupo: 1 })).toBe(0)
    expect(cantidadDe(r, 'horasSinCubrir', { materia: 'prog', componente: 'HL', subgrupo: 2 })).toBe(2)
  })

  test('el horario completo del proyecto base no tiene horas sin cubrir', () => {
    expect(cantidad(evaluarCon(horarioCompleto()), 'horasSinCubrir')).toBe(0)
  })
})

describe('clase sin asignación', () => {
  test('componente sin asignación, subgrupo incongruente, profesor distinto o salón desconocido', () => {
    const r = evaluarCon([
      clase({ grupo: '932', materia: 'prog', componente: 'HC', dia: 'lun', hora: 14, duracion: 2 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', subgrupo: 1, dia: 'lun', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', dia: 'mar', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'red', componente: 'HC', profesor: 'P02', dia: 'mie', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'tres', componente: 'HC', salon: 'NO-EXISTE', dia: 'jue', hora: 7, duracion: 1 }),
    ])
    expect(cantidad(r, 'claseSinAsignacion')).toBe(2 + 1 + 2 + 1 + 1)
  })
})

describe('choques de grupo', () => {
  test('dos clases del grupo a la misma hora', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 8, duracion: 2, salon: 'AULA2' }),
    ])
    expect(cantidad(r, 'choqueGrupo')).toBe(1)
  })

  test('A y B a la misma hora no chocan; el grupo completo con A sí', () => {
    const subgrupos = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(subgrupos, 'choqueGrupo')).toBe(0)
    const conGrupo = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 8, duracion: 1 }),
    ])
    expect(cantidad(conGrupo, 'choqueGrupo')).toBe(1)
  })

  // Subgrupos fijos (supuesto; ver contexto.md): la A son los mismos alumnos en todas las materias, y la B también. Un
  // bloque de la A choca con la A y con el grupo completo, nunca con la B.
  test('A de una materia y B de otra a la misma hora, con distinto profesor y salón, no chocan', () => {
    const r = evaluarCon(
      [
        clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
        clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13', profesor: 'P01' }),
      ],
      (p) => {
        p.asignaciones.find((a) => a.grupo === '931' && a.materia === 'bd')!.profesor = 'P01'
      },
    )
    expect(cantidad(r, 'choqueGrupo')).toBe(0)
    expect(cantidad(r, 'choqueProfesor')).toBe(0)
    expect(cantidad(r, 'choqueSalon')).toBe(0)
    expect(cantidad(r, 'claseSinAsignacion')).toBe(0)
  })

  test('A de una materia y A de otra sí chocan', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 1, salon: 'LAB13' }),
    ])
    expect(cantidadDe(r, 'choqueGrupo', { grupo: '931' })).toBe(2 + 1)
    expect(r.violaciones.filter((v) => v.regla === 'choqueGrupo').map((v) => v.dia)).toEqual(['lun', 'mar'])
  })

  test('grupo completo con A y B a la vez: 1 choque por hora (basta quitar el completo)', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(r, 'choqueGrupo')).toBe(2)
  })

  test('A y B del mismo componente más un subgrupo de otra materia: 1 choque por hora', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 8, duracion: 1, salon: 'AULA' }),
    ])
    expect(cantidad(r, 'choqueGrupo')).toBe(1)
  })

  test('dos A y dos B a la misma hora: 2 choques por hora', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'AULA2' }),
    ])
    expect(cantidad(r, 'choqueGrupo')).toBe(4)
  })

  test('dos bloques del mismo subgrupo y componente encimados chocan', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 1, salon: 'LAB13' }),
    ])
    expect(cantidad(r, 'choqueGrupo')).toBe(1)
  })
})

describe('nombres en los mensajes', () => {
  test('"931 · Programación L · A" para un subgrupo y sin letra para el grupo completo', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 1, salon: 'LAB' }),
    ])
    const mensajes = r.violaciones.map((v) => v.mensaje)
    expect(mensajes).toContain('931 · Programación L · A · lun 7–9 · AULA · P02: laboratorio en salón sin computadoras')
    expect(mensajes.some((m) => m.includes('931 · Matemáticas C · lun 7–8 · LAB · P01'))).toBe(true)
    expect(mensajes.some((m) => m.includes('931 · Programación L · A; 931 · Matemáticas C') || m.includes('931 · Matemáticas C; 931 · Programación L · A'))).toBe(true)
  })
})

describe('choques de profesor', () => {
  test('el mismo profesor en dos grupos a la vez', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 14, duracion: 2 }),
      clase({ grupo: '932', materia: 'mat', componente: 'HT', dia: 'lun', hora: 15, duracion: 1, salon: 'AULA2' }),
    ])
    expect(cantidad(r, 'choqueProfesor')).toBe(1)
  })

  test('A y B del mismo componente con el mismo profesor a la vez: choque de profesor, no de grupo', () => {
    // Caso del sintético: 972 Aplicaciones Móviles L A y B, P02, jueves 19–21, en E40-DIBB y E45-LR.
    const mismo = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(mismo, 'choqueProfesor')).toBe(2)
    expect(cantidad(mismo, 'choqueGrupo')).toBe(0)
    expect(cantidad(mismo, 'choqueSalon')).toBe(0)
    const v = mismo.violaciones.find((x) => x.regla === 'choqueProfesor')!
    expect(v.profesor).toBe('P02')
    expect(v.clases).toHaveLength(2)
    // A y B a horas distintas: sin choques.
    const separados = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(separados, 'choqueProfesor')).toBe(0)
  })

  test('A y B del mismo componente en el mismo salón a la vez: choque de salón', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2 }),
    ])
    expect(cantidad(r, 'choqueSalon')).toBe(2)
    expect(cantidad(r, 'choqueGrupo')).toBe(0)
  })

  test('el mismo profesor en dos asignaciones a la vez', () => {
    const distintas = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(distintas, 'choqueProfesor')).toBe(2)
  })
})

describe('choques de salón', () => {
  test('dos grupos en el mismo salón; en el virtual no chocan', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'lun', hora: 8, duracion: 2 }),
      clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'mar', hora: 7, duracion: 2, salon: 'Virtual' }),
      clase({ grupo: '932', materia: 'mat', componente: 'HT', dia: 'mar', hora: 7, duracion: 1, salon: 'Virtual' }),
    ])
    expect(cantidad(r, 'choqueSalon')).toBe(1)
  })
})

describe('salón ocupado por otro programa', () => {
  test('casilla ocupada', () => {
    const r = evaluarCon([clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 8, duracion: 2, salon: 'OCUPADO' })])
    expect(cantidad(r, 'salonOcupado')).toBe(1)
  })
})

describe('disponibilidad y máximo por día del profesor', () => {
  test('clase en una casilla no disponible', () => {
    const r = evaluarCon([clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'vie', hora: 7, duracion: 2 })])
    expect(cantidad(r, 'disponibilidadProfesor')).toBe(1)
  })

  test('más horas que el máximo; cuenta horas distintas del día (A y B a la vez ya son choque de profesor)', () => {
    const p01 = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 9, duracion: 2 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 11, duracion: 1 }),
    ])
    expect(cantidad(p01, 'maxHorasDia')).toBe(1)
    const p02 = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 7, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(p02, 'maxHorasDia')).toBe(0)
    expect(cantidad(p02, 'choqueProfesor')).toBe(2)
    // A y B a horas distintas: 4 h de P02 ese día, que tiene máximo 2.
    const separados = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(separados, 'maxHorasDia')).toBe(2)
  })
})

describe('capacidad y equipo', () => {
  test('grupo completo en salón chico; subgrupo de 13 cabe en 13; virtual sin límite', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'CHICO' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'mar', hora: 7, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'mie', hora: 7, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'jue', hora: 7, duracion: 1, salon: 'Virtual' }),
    ])
    expect(cantidad(r, 'capacidad')).toBe(2 + 2)
  })

  test('HL con cómputo en aula; HC en aula sí puede', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'mar', hora: 7, duracion: 2, salon: 'AULA' }),
    ])
    expect(cantidad(r, 'computadoras')).toBe(2)
  })

  test('salón sin proyector', () => {
    const r = evaluarCon([clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'SINPROY' })])
    expect(cantidad(r, 'proyector')).toBe(2)
  })
})

describe('profesor null', () => {
  test('se salta choques, disponibilidad, máximo y "prefiere no"', () => {
    const r = evaluarCon(
      [
        clase({ grupo: '931', materia: 'mat', componente: 'HC', profesor: null, dia: 'vie', hora: 7, duracion: 2 }),
        clase({ grupo: '932', materia: 'mat', componente: 'HC', profesor: null, dia: 'vie', hora: 7, duracion: 2, salon: 'AULA2' }),
        clase({ grupo: '931', materia: 'mat', componente: 'HT', profesor: null, dia: 'mar', hora: 7, duracion: 1 }),
        clase({ grupo: '931', materia: 'red', componente: 'HC', profesor: null, dia: 'vie', hora: 9, duracion: 4 }),
      ],
      (p) => {
        for (const a of p.asignaciones) a.profesor = null
      },
    )
    for (const regla of ['choqueProfesor', 'disponibilidadProfesor', 'maxHorasDia', 'prefiereNo'] as const) {
      expect(cantidad(r, regla)).toBe(0)
    }
    expect(cantidad(r, 'claseSinAsignacion')).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Reglas blandas
// ---------------------------------------------------------------------------

describe('bloque largo', () => {
  test('3 h cuesta 50; 4 h cuesta 100', () => {
    const tres = evaluarCon([clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 7, duracion: 3 })])
    expect(cantidad(tres, 'bloqueLargo')).toBe(1)
    expect(tres.desglose.bloqueLargo.penalizacion).toBe(50)
    const cuatro = evaluarCon([clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 7, duracion: 4 })])
    expect(cantidad(cuatro, 'bloqueLargo')).toBe(2)
    expect(cuatro.desglose.bloqueLargo.penalizacion).toBe(100)
  })

  test('dos bloques seguidos de la misma materia forman una racha', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 9, duracion: 1 }),
    ])
    expect(cantidad(r, 'bloqueLargo')).toBe(1)
  })

  test('por perfil de alumno: A seguido de B no es racha; clase seguida de A sí, solo para A', () => {
    const ab = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2 }),
    ])
    expect(cantidad(ab, 'bloqueLargo')).toBe(0)
    const claseYA = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 9, duracion: 2 }),
    ])
    expect(cantidad(claseYA, 'bloqueLargo')).toBe(2)
    expect(cantidadDe(claseYA, 'bloqueLargo', { subgrupo: 1 })).toBe(2)
  })
})

describe('hueco', () => {
  test('horas vacías entre la primera y la última clase del día', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 10, duracion: 1 }),
    ])
    expect(cantidad(r, 'hueco')).toBe(2)
    expect(r.desglose.hueco.penalizacion).toBe(20)
  })

  test('sobre la unión de los subgrupos; el bloque virtual no cuenta', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2 }),
      clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 14, duracion: 1, salon: 'Virtual' }),
    ])
    expect(cantidad(r, 'hueco')).toBe(0)
  })

  test('un hueco que solo tiene una mitad cuenta', () => {
    // Clase 7–9; la A tiene laboratorio de 11 a 13 y la B de 9 a 11 (con otro profesor). La unión no
    // tiene huecos, pero la A queda libre de 9 a 11.
    const r = evaluarCon(
      [
        clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
        clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 11, duracion: 2 }),
        clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2, salon: 'LAB13', profesor: 'P01' }),
      ],
      (p) => {
        p.asignaciones.find((a) => a.grupo === '931' && a.materia === 'bd')!.profesor = 'P01'
      },
    )
    expect(cantidad(r, 'hueco')).toBe(2)
    const v = r.violaciones.find((x) => x.regla === 'hueco')!
    expect(v.subgrupo).toBe(1)
    expect(v.mensaje).toBe('931 · A · lun: 2 h de hueco (9–11)')
  })

  test('huecos en las dos mitades a la vez: cuenta el peor perfil, no la suma', () => {
    // Clase 7–9 y 13–14; A de 9 a 11 y B de 11 a 13: cada mitad tiene 2 h de hueco.
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 9, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 11, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 13, duracion: 1 }),
    ])
    expect(cantidad(r, 'hueco')).toBe(2)
  })

  test('las horas de una restricción obligatoria del grupo no cuentan', () => {
    // Jueves de 9 a 10 y de 13 a 14: vacías 10, 11 y 12; la 11 es la hora universitaria.
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'jue', hora: 9, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'jue', hora: 13, duracion: 1 }),
    ])
    expect(cantidad(r, 'hueco')).toBe(2)
    // Solo la restricción en medio: sin hueco.
    const justo = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'jue', hora: 10, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'jue', hora: 12, duracion: 1 }),
    ])
    expect(cantidad(justo, 'hueco')).toBe(0)
  })

  test('las restricciones de profesor, de salón o preferentes sí cuentan como hueco', () => {
    // Martes 15 es restricción del profesor P02 (no del grupo); miércoles 10, preferente del 931.
    const r = evaluarCon([
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'mar', hora: 14, duracion: 1 }),
      clase({ grupo: '932', materia: 'mat', componente: 'HT', dia: 'mar', hora: 16, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mie', hora: 9, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'mie', hora: 11, duracion: 1 }),
    ])
    expect(cantidadDe(r, 'hueco', { grupo: '932' })).toBe(1)
    expect(cantidadDe(r, 'hueco', { grupo: '931' })).toBe(1)
  })
})

describe('fuera de turno', () => {
  test('matutino después de las 14 y vespertino antes de las 14', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 14, duracion: 2 }),
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'lun', hora: 13, duracion: 2 }),
    ])
    expect(cantidad(r, 'fueraDeTurno')).toBe(3)
  })

  test('por perfil: la A de 14 a 16 y la B de 16 a 18 cuentan 2 h, no 4', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 14, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 16, duracion: 2, salon: 'LAB13' }),
    ])
    expect(cantidad(r, 'fueraDeTurno')).toBe(2)
  })

  test('turno libre no se penaliza; el bloque virtual no cuenta', () => {
    const libre = evaluarCon([clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 18, duracion: 2 })], (p) => {
      p.grupos[0].turno = 'libre'
    })
    expect(cantidad(libre, 'fueraDeTurno')).toBe(0)
    const virtual = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 21, duracion: 2, salon: 'Virtual', fija: true }),
    ])
    expect(cantidad(virtual, 'fueraDeTurno')).toBe(0)
  })
})

describe('misma materia el mismo día', () => {
  test('C de 1 h + T de 1 h no se penaliza; C de 2 h + T de 1 h cobra 1 hora', () => {
    const dos = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 10, duracion: 1 }),
    ])
    expect(cantidad(dos, 'mismaMateriaMismoDia')).toBe(0)
    const tres = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 10, duracion: 1 }),
    ])
    expect(cantidad(tres, 'mismaMateriaMismoDia')).toBe(1)
    expect(tres.desglose.mismaMateriaMismoDia.penalizacion).toBe(5)
  })

  test('C de 2 h + L A de 1 h + L B de 1 h cobra el peor perfil: 1 hora', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 10, duracion: 1 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 12, duracion: 1 }),
    ])
    // Perfil A: C 2 h + L A 1 h = 3 h (1 de más); perfil B: lo mismo. No se suman: se toma el peor.
    expect(cantidad(r, 'mismaMateriaMismoDia')).toBe(1)
    expect(r.desglose.mismaMateriaMismoDia.penalizacion).toBe(5)
  })

  test('el bloque virtual sí cuenta', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 12, duracion: 1, salon: 'Virtual' }),
    ])
    expect(cantidad(r, 'mismaMateriaMismoDia')).toBe(1)
  })
})

describe('cambio de salón y de edificio', () => {
  test('bloques seguidos en salones distintos; si no son seguidos, no', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 9, duracion: 1, salon: 'AULA2' }),
      clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 11, duracion: 2, salon: 'AULA' }),
    ])
    expect(cantidad(r, 'cambioSalon')).toBe(1)
    expect(cantidad(r, 'cambioEdificio')).toBe(0)
  })

  test('una clase seguida de A y B en dos salas cuenta una (peor perfil); A seguido de B no cuenta', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 9, duracion: 2, salon: 'LAB' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2, salon: 'LAB13' }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 2, salon: 'LAB' }),
      clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'mar', hora: 9, duracion: 2, salon: 'LAB13' }),
    ])
    // Lunes: el perfil A cambia de AULA a LAB y el B de AULA a LAB13; cuenta el peor, 1.
    expect(cantidad(r, 'cambioSalon')).toBe(1)
  })

  test('el bloque virtual no cuenta', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 9, duracion: 1, salon: 'Virtual' }),
    ])
    expect(cantidad(r, 'cambioSalon')).toBe(0)
  })

  test('cambio de edificio: con peso 0 no suma; con peso 1 sí', () => {
    const horario = [
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'lun', hora: 9, duracion: 1, salon: 'LAB' }),
    ]
    const cero = evaluarCon(horario)
    expect(cantidad(cero, 'cambioEdificio')).toBe(1)
    expect(cero.desglose.cambioEdificio.penalizacion).toBe(0)
    const uno = evaluarCon(horario, (p) => {
      p.configuracion.pesos.cambioEdificio = 1
    })
    expect(uno.desglose.cambioEdificio.penalizacion).toBe(1)
    expect(uno.blandas - cero.blandas).toBe(1)
  })
})

describe('preferencias', () => {
  test('"prefiere no" del profesor', () => {
    const r = evaluarCon([clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mar', hora: 7, duracion: 2 })])
    expect(cantidad(r, 'prefiereNo')).toBe(1)
  })

  test('restricción preferente: solo al grupo indicado', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'mie', hora: 9, duracion: 2 }),
      clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'mie', hora: 10, duracion: 2, salon: 'AULA2' }),
    ])
    expect(cantidad(r, 'restriccionPreferente')).toBe(1)
    expect(cantidad(r, 'restriccionObligatoria')).toBe(0)
  })
})

describe('laboratorio antes que la clase', () => {
  test('por subgrupo: los dos laboratorios antes de la clase cuestan 2', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'mie', hora: 7, duracion: 2 }),
    ])
    expect(cantidad(r, 'laboratorioAntesDeClase')).toBe(2)
    expect(r.desglose.laboratorioAntesDeClase.penalizacion).toBe(6)
  })

  test('la clase primero no cuesta; solo el subgrupo que va antes', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 2 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 9, duracion: 2, salon: 'AULA' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'mar', hora: 7, duracion: 2 }),
    ])
    expect(cantidad(r, 'laboratorioAntesDeClase')).toBe(1)
    expect(cantidadDe(r, 'laboratorioAntesDeClase', { subgrupo: 1 })).toBe(1)
  })
})

describe('HC o HT en sala de cómputo', () => {
  test('cobra por hora; el HL no', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2, salon: 'LAB' }),
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'mar', hora: 7, duracion: 1, salon: 'LAB' }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'mie', hora: 7, duracion: 2, salon: 'LAB' }),
    ])
    expect(cantidad(r, 'salaComputoSinLaboratorio')).toBe(3)
  })
})

describe('partición flexible y fragmentación', () => {
  test('4 h en 2+1+1 y 1+1+1+1 cubren sin violación dura y cuestan 1 y 2 bloques extra', () => {
    const red = (duraciones: number[]) =>
      duraciones.map((duracion, i) => clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'lun', hora: 7 + 3 * i, duracion }))
    const tres = evaluarCon(red([2, 1, 1]))
    expect(cantidadDe(tres, 'horasSinCubrir', { materia: 'red' })).toBe(0)
    expect(cantidad(tres, 'fragmentacion')).toBe(1)
    expect(tres.desglose.fragmentacion.penalizacion).toBe(3)
    const cuatro = evaluarCon(red([1, 1, 1, 1]))
    expect(cantidadDe(cuatro, 'horasSinCubrir', { materia: 'red' })).toBe(0)
    expect(cantidad(cuatro, 'fragmentacion')).toBe(2)
  })

  test('5 h: la preferida es 2+2+1; la alternativa 2+3 no fragmenta pero cuesta un bloque largo', () => {
    const cinco = (duraciones: number[]) =>
      duraciones.map((duracion, i) => clase({ grupo: '931', materia: 'cinco', componente: 'HC', dia: 'lun', hora: 7 + 4 * i, duracion }))
    const preferida = evaluarCon(cinco([2, 2, 1]))
    expect(cantidad(preferida, 'fragmentacion')).toBe(0)
    expect(cantidad(preferida, 'bloqueLargo')).toBe(0)
    const alternativa = evaluarCon(cinco([2, 3]))
    expect(cantidadDe(alternativa, 'horasSinCubrir', { materia: 'cinco' })).toBe(0)
    expect(cantidad(alternativa, 'fragmentacion')).toBe(0)
    expect(cantidad(alternativa, 'bloqueLargo')).toBe(1)
  })

  test('un solo bloque de 3 h en una materia de 3 h cubre y solo cuesta el bloque largo', () => {
    const r = evaluarCon([clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 7, duracion: 3 })])
    expect(cantidadDe(r, 'horasSinCubrir', { materia: 'tres' })).toBe(0)
    expect(cantidad(r, 'fragmentacion')).toBe(0)
    expect(r.desglose.bloqueLargo.penalizacion).toBe(50)
  })

  test('cada subgrupo se mide aparte', () => {
    const r = evaluarCon([
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'lun', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'mar', hora: 7, duracion: 1 }),
      clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'lun', hora: 9, duracion: 2 }),
    ])
    expect(cantidadDe(r, 'fragmentacion', { subgrupo: 1 })).toBe(1)
    expect(cantidadDe(r, 'fragmentacion', { subgrupo: 2 })).toBe(0)
  })
})

describe('horario parejo', () => {
  test('entradas 7, 8 y 10, salidas 12, 13 y 13 cuestan 3 × (3 + 1)', () => {
    const c = (dia: 'lun' | 'mar' | 'mie', hora: number, duracion: number, materia = 'red') =>
      clase({ grupo: '931', materia, componente: 'HC', dia, hora, duracion })
    const r = evaluarCon([
      c('lun', 7, 2),
      c('lun', 9, 2, 'tres'),
      c('lun', 11, 1, 'mat'),
      c('mar', 8, 2),
      c('mar', 10, 2, 'tres'),
      c('mar', 12, 1, 'mat'),
      c('mie', 10, 2),
      c('mie', 12, 1, 'mat'),
      // El bloque virtual no cuenta.
      clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'jue', hora: 21, duracion: 2, salon: 'Virtual', fija: true }),
    ])
    expect(cantidad(r, 'horarioParejo')).toBe(4)
    expect(r.desglose.horarioParejo.penalizacion).toBe(12)
    expect(cantidad(r, 'hueco')).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// Generales
// ---------------------------------------------------------------------------

/** Un horario sin violaciones duras para el proyecto base. */
function horarioCompleto() {
  return [
    clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 7, duracion: 2 }),
    clase({ grupo: '931', materia: 'mat', componente: 'HT', dia: 'mar', hora: 9, duracion: 1 }),
    clase({ grupo: '931', materia: 'prog', componente: 'HC', dia: 'lun', hora: 9, duracion: 2 }),
    clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 1, dia: 'mar', hora: 10, duracion: 2 }),
    clase({ grupo: '931', materia: 'prog', componente: 'HL', subgrupo: 2, dia: 'vie', hora: 10, duracion: 2, salon: 'LAB13' }),
    clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 1, dia: 'mie', hora: 7, duracion: 2 }),
    clase({ grupo: '931', materia: 'bd', componente: 'HL', subgrupo: 2, dia: 'jue', hora: 7, duracion: 2 }),
    clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'mie', hora: 9, duracion: 2 }),
    clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'jue', hora: 9, duracion: 1 }),
    clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'vie', hora: 8, duracion: 2 }),
    clase({ grupo: '931', materia: 'red', componente: 'HC', dia: 'jue', hora: 12, duracion: 2 }),
    clase({ grupo: '931', materia: 'cinco', componente: 'HC', dia: 'lun', hora: 11, duracion: 2 }),
    clase({ grupo: '931', materia: 'cinco', componente: 'HC', dia: 'mar', hora: 12, duracion: 2 }),
    clase({ grupo: '931', materia: 'cinco', componente: 'HC', dia: 'mie', hora: 11, duracion: 1 }),
    clase({ grupo: '932', materia: 'mat', componente: 'HC', dia: 'lun', hora: 14, duracion: 2 }),
    clase({ grupo: '932', materia: 'mat', componente: 'HT', dia: 'mar', hora: 14, duracion: 1 }),
  ]
}

describe('generales', () => {
  test('el horario completo del proyecto base no tiene violaciones duras', () => {
    const r = evaluarCon(horarioCompleto())
    expect(r.violaciones.filter((v) => v.tipo === 'dura')).toEqual([])
    expect(r.duras).toBe(0)
  })

  test('comparación jerárquica: primero duras, luego blandas', () => {
    const base = evaluarCon(horarioCompleto())
    const conDura: ResultadoAptitud = { ...base, duras: 1, blandas: 0 }
    const sinDura: ResultadoAptitud = { ...base, duras: 0, blandas: 500 }
    expect(compararAptitud(sinDura, conDura)).toBeLessThan(0)
    expect(compararAptitud(conDura, sinDura)).toBeGreaterThan(0)
    expect(compararAptitud({ ...base, blandas: 10 }, { ...base, blandas: 20 })).toBeLessThan(0)
    expect(compararAptitud(base, { ...base })).toBe(0)
  })

  test('con y sin detalle dan el mismo desglose, y las violaciones suman el desglose', () => {
    const proyecto = proyectoBase()
    const horario = [
      ...horarioCompleto(),
      clase({ grupo: '931', materia: 'mat', componente: 'HC', dia: 'lun', hora: 8, duracion: 2, salon: 'CHICO' }),
      clase({ grupo: '932', materia: 'prog', componente: 'HC', dia: 'vie', hora: 7, duracion: 3, salon: 'LAB' }),
    ]
    const ix = prepararIndice(proyecto)
    const rapido = evaluar(ix, horario)
    const detalle = evaluar(ix, horario, { detalle: true })
    expect(rapido.desglose).toEqual(detalle.desglose)
    expect(rapido.violaciones).toEqual([])
    for (const regla of REGLAS) {
      const suma = detalle.violaciones.filter((v) => v.regla === regla).reduce((s, v) => s + v.cantidad, 0)
      expect(suma, regla).toBe(detalle.desglose[regla].cantidad)
    }
  })

  test('reutilizar el índice no arrastra datos de la evaluación anterior', () => {
    const proyecto = proyectoBase()
    const ix = prepararIndice(proyecto)
    const otro = [clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'vie', hora: 7, duracion: 3 })]
    const primero = evaluar(ix, horarioCompleto())
    evaluar(ix, otro)
    expect(evaluar(ix, horarioCompleto())).toEqual(primero)
    expect(evaluar(prepararIndice(proyecto), otro)).toEqual(evaluar(ix, otro))
  })

  test('excluir reglas las saca de los totales pero las deja en el desglose', () => {
    const horario = [clase({ grupo: '931', materia: 'tres', componente: 'HC', dia: 'lun', hora: 7, duracion: 3 })]
    const todo = evaluarCon(horario)
    const proyecto = proyectoBase()
    const sin = evaluar(prepararIndice(proyecto), horario, { excluir: ['horasSinCubrir', 'bloqueLargo'] })
    expect(sin.excluidas).toEqual(['horasSinCubrir', 'bloqueLargo'])
    expect(sin.duras).toBe(todo.duras - todo.desglose.horasSinCubrir.cantidad)
    expect(sin.blandas).toBe(todo.blandas - 50)
    expect(sin.desglose.bloqueLargo.penalizacion).toBe(50)
  })
})
