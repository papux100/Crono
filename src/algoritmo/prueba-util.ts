// Proyecto mínimo y ayudas para las pruebas de la aptitud. Cada prueba arma un horario a mano
// sobre este proyecto y revisa la cantidad de una regla.

import { PESOS_POR_DEFECTO, type Clase, type Proyecto } from '../modelo/index.ts'
import { evaluarProyecto, type ResultadoAptitud } from './aptitud.ts'
import type { Regla } from './reglas.ts'

/**
 * Proyecto base:
 * - 931 (25 alumnos, matutino) y 932 (25, vespertino), semestre 3.
 * - Materias: mat (HC 2, HT 1), prog (HC 2, HL 2 en subgrupos), bd (HL 2 en subgrupos),
 *   tres (HC 3), red (HC 4), cinco (HC 5).
 * - P01: ocupado vie 7, prefiere no mar 7, máximo 4 h por día. P02: máximo 2 h por día.
 * - Salones: AULA y AULA2 (E45, 40), LAB (E40, cómputo, 26), LAB13 (E40, cómputo, 13), CHICO (E1, 10),
 *   SINPROY (E1, 40, sin proyector), OCUPADO (E1, 40, ocupado lun 9) y Virtual.
 * - Restricciones obligatorias: jue 11–12 todos; lun 20–21 semestre 3; mar 15–16 profesor P02;
 *   vie 19–20 salón LAB. Preferente: mie 10–11 grupo 931.
 */
export function proyectoBase(): Proyecto {
  const aula = { tipo: 'aula' as const, computadoras: false, proyector: true, ocupado: [] }
  const computo = { tipo: 'computo' as const, computadoras: true, proyector: true, ocupado: [] }
  return {
    configuracion: {
      dias: ['lun', 'mar', 'mie', 'jue', 'vie'],
      horaInicio: 7,
      horaFin: 21,
      periodo: '2026-2',
      carrera: 'ISyTE',
      pesos: { ...PESOS_POR_DEFECTO },
      formatoExportacion: 'xlsx',
      algoritmo: {
        tipo: 'memetico',
        poblacion: 10,
        generaciones: 10,
        cruza: 0.8,
        mutacion: 0.5,
        busquedaLocal: 1,
        pasosBusquedaLocal: 50,
        paroSinMejora: 5,
        semilla: 1,
        respetarFijas: true,
      },
    },
    materias: [
      { id: 'mat', nombre: 'Matemáticas', semestre: 3, hc: 2, hl: 0, ht: 1, requiereComputo: false, requiereProyector: true },
      { id: 'prog', nombre: 'Programación', semestre: 3, hc: 2, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true },
      { id: 'bd', nombre: 'Bases de Datos', semestre: 3, hc: 0, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true },
      { id: 'tres', nombre: 'Tres', semestre: 3, hc: 3, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true },
      { id: 'red', nombre: 'Redes', semestre: 3, hc: 4, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true },
      { id: 'cinco', nombre: 'Cinco', semestre: 3, hc: 5, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true },
    ],
    grupos: [
      { id: '931', semestre: 3, alumnos: 25, turno: 'matutino', materias: ['mat', 'prog', 'bd', 'tres', 'red', 'cinco'] },
      { id: '932', semestre: 3, alumnos: 25, turno: 'vespertino', materias: ['mat'] },
    ],
    asignaciones: [
      { grupo: '931', materia: 'mat', componente: 'HC', profesor: 'P01' },
      { grupo: '931', materia: 'mat', componente: 'HT', profesor: 'P01' },
      { grupo: '931', materia: 'prog', componente: 'HC', profesor: 'P01' },
      { grupo: '931', materia: 'prog', componente: 'HL', profesor: 'P02', subgrupos: 2 },
      { grupo: '931', materia: 'bd', componente: 'HL', profesor: 'P02', subgrupos: 2 },
      { grupo: '931', materia: 'tres', componente: 'HC', profesor: null },
      { grupo: '931', materia: 'red', componente: 'HC', profesor: 'P01' },
      { grupo: '931', materia: 'cinco', componente: 'HC', profesor: null },
      { grupo: '932', materia: 'mat', componente: 'HC', profesor: 'P02' },
      { grupo: '932', materia: 'mat', componente: 'HT', profesor: 'P01' },
    ],
    profesores: [
      { id: 'P01', maxHorasDia: 4, ocupado: [['vie', 7]], prefiereNo: [['mar', 7]] },
      { id: 'P02', maxHorasDia: 2, ocupado: [], prefiereNo: [] },
    ],
    salones: [
      { id: 'AULA', edificio: 'E45', capacidad: 40, ...aula },
      { id: 'AULA2', edificio: 'E45', capacidad: 40, ...aula },
      { id: 'LAB', edificio: 'E40', capacidad: 26, ...computo },
      { id: 'LAB13', edificio: 'E40', capacidad: 13, ...computo },
      { id: 'CHICO', edificio: 'E1', capacidad: 10, ...aula },
      { id: 'SINPROY', edificio: 'E1', capacidad: 40, ...aula, proyector: false },
      { id: 'OCUPADO', edificio: 'E1', capacidad: 40, ...aula, ocupado: [['lun', 9]] },
      { id: 'Virtual', edificio: 'Virtual', capacidad: 0, ...aula, virtual: true },
    ],
    restricciones: [
      { id: 'hu', nombre: 'Hora universitaria', dias: ['jue'], desde: 11, hasta: 12, tipo: 'obligatoria', aplicaA: { tipo: 'todos' } },
      { id: 'sem', nombre: 'Semestre 3', dias: ['lun'], desde: 20, hasta: 21, tipo: 'obligatoria', aplicaA: { tipo: 'semestres', ids: [3] } },
      { id: 'prof', nombre: 'Junta P02', dias: ['mar'], desde: 15, hasta: 16, tipo: 'obligatoria', aplicaA: { tipo: 'profesores', ids: ['P02'] } },
      { id: 'sal', nombre: 'Mantenimiento LAB', dias: ['vie'], desde: 19, hasta: 20, tipo: 'obligatoria', aplicaA: { tipo: 'salones', ids: ['LAB'] } },
      { id: 'isyte', nombre: 'Hora ISyTE', dias: ['mie'], desde: 10, hasta: 11, tipo: 'preferente', aplicaA: { tipo: 'grupos', ids: ['931'] } },
    ],
    horario: [],
  }
}

let contador = 0

type ClaseParcial = Pick<Clase, 'grupo' | 'materia' | 'componente' | 'dia' | 'hora' | 'duracion'> & Partial<Clase>

/**
 * Clase con valores por defecto: el profesor de su asignación en el proyecto base, salón LAB si es
 * HL y AULA si no, y no fija.
 */
export function clase(parcial: ClaseParcial): Clase {
  const base = proyectoBase()
  const asignacion = base.asignaciones.find(
    (a) => a.grupo === parcial.grupo && a.materia === parcial.materia && a.componente === parcial.componente,
  )
  return {
    id: `c${++contador}`,
    profesor: asignacion?.profesor ?? null,
    salon: parcial.componente === 'HL' ? 'LAB' : 'AULA',
    fija: false,
    ...parcial,
  }
}

/** Evalúa con detalle el proyecto base (o uno modificado) con esas clases. */
export function evaluarCon(clases: Clase[], cambiar?: (p: Proyecto) => void): ResultadoAptitud {
  const proyecto = proyectoBase()
  cambiar?.(proyecto)
  proyecto.horario = clases
  return evaluarProyecto(proyecto, { detalle: true })
}

export function cantidad(resultado: ResultadoAptitud, regla: Regla): number {
  return resultado.desglose[regla].cantidad
}

/** Suma de las violaciones de una regla que cumplen el filtro (p. ej. de una materia). */
export function cantidadDe(
  resultado: ResultadoAptitud,
  regla: Regla,
  filtro: { grupo?: string; materia?: string; componente?: string; subgrupo?: 1 | 2 },
): number {
  return resultado.violaciones
    .filter((v) => v.regla === regla)
    .filter((v) => Object.entries(filtro).every(([k, valor]) => v[k as keyof typeof filtro] === valor))
    .reduce((suma, v) => suma + v.cantidad, 0)
}
