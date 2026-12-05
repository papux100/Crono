// Pruebas del panel del Mapa curricular: borrador, aviso de cambios sin guardar, guardar, confirmar,
// quitar y mover por arrastre.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import datosSintetico from '../../datos/sintetico.json'
import type { Proyecto } from '../modelo/index.ts'
import {
  borradorCambiado,
  borradorDe,
  cambiarBorrador,
  cancelarAviso,
  cancelarConfirmacion,
  confirmar,
  datosDeBorrador,
  descartar,
  guardar,
  guardarYSeguir,
  hayCambiosSinGuardar,
  lineasOperacion,
  nombreAbierta,
  PANEL_MAPA_INICIAL,
  pedir,
  pedirQuitar,
  recargar,
  tituloOperacion,
  type EstadoPanelMapa,
} from './panel-mapa.ts'

const sintetico = () => structuredClone(datosSintetico) as unknown as Proyecto
const materia = (p: Proyecto, id: string) => p.materias.find((m) => m.id === id)!
const datosDe = (p: Proyecto, id: string) => {
  const { id: _id, ...datos } = materia(p, id)
  return datos
}
/** Abre una tarjeta desde el panel vacío. */
const abrir = (p: Proyecto, id: string) => pedir(PANEL_MAPA_INICIAL, p, { tipo: 'editar', id }).panel
const conNombre = (panel: EstadoPanelMapa, nombre: string) => cambiarBorrador(panel, { ...panel.borrador!, nombre })

describe('borrador', () => {
  test('borradorCambiado: sin cambios, espacios en el nombre, horas y casillas', () => {
    const p = sintetico()
    const datos = datosDe(p, 'metodologia-investigacion')
    const b = borradorDe(datos)
    expect(borradorCambiado(datos, b)).toBe(false)
    expect(borradorCambiado(datos, { ...b, nombre: `  ${datos.nombre} ` })).toBe(false)
    expect(borradorCambiado(datos, { ...b, hc: `0${datos.hc}` })).toBe(false)
    expect(borradorCambiado(datos, { ...b, hc: String(datos.hc + 1) })).toBe(true)
    expect(borradorCambiado(datos, { ...b, hc: '' })).toBe(true)
    expect(borradorCambiado(datos, { ...b, requiereProyector: !b.requiereProyector })).toBe(true)
    expect(borradorCambiado(datos, { ...b, optativa: !b.optativa })).toBe(true)
    expect(borradorCambiado(datos, { ...b, semestre: datos.semestre + 1 })).toBe(true)
  })

  test('datosDeBorrador: nombre sin espacios, horas como número y errores si no sirve', () => {
    const b = borradorDe({ nombre: ' Cuántica ', semestre: 3, hc: 2, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true })
    expect(datosDeBorrador(b).datos).toEqual({ nombre: 'Cuántica', semestre: 3, hc: 2, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true, optativa: false })
    expect(datosDeBorrador({ ...b, nombre: ' ' }).datos).toBeNull()
    expect(datosDeBorrador({ ...b, hc: '0', hl: '0', ht: '0' }).errores).not.toEqual({})
  })
})

describe('abrir otra tarjeta', () => {
  test('sin cambios cambia directo; con cambios deja el aviso y no cambia nada más', () => {
    const p = sintetico()
    const [a, b] = p.materias
    const panel = abrir(p, a.id)
    expect(panel.abierta).toEqual({ modo: 'editar', id: a.id })
    expect(nombreAbierta(panel, p)).toBe(a.nombre)
    expect(pedir(panel, p, { tipo: 'editar', id: b.id }).panel.abierta).toEqual({ modo: 'editar', id: b.id })

    const sucio = conNombre(panel, 'Otro nombre')
    expect(hayCambiosSinGuardar(sucio, p)).toBe(true)
    const r = pedir(sucio, p, { tipo: 'editar', id: b.id })
    expect(r.proyecto).toBe(p)
    expect(r.panel.abierta).toEqual({ modo: 'editar', id: a.id })
    expect(r.panel.aviso).toEqual({ tipo: 'editar', id: b.id })
    // La misma tarjeta no avisa.
    expect(pedir(sucio, p, { tipo: 'editar', id: a.id }).panel.aviso).toBeNull()
    // "Agregar materia" con cambios también avisa.
    expect(pedir(sucio, p, { tipo: 'agregar', semestre: 5 }).panel.aviso).toEqual({ tipo: 'agregar', semestre: 5 })
  })

  test('Cancelar conserva el borrador; Descartar abre la otra sin guardar', () => {
    const p = sintetico()
    const [a, b] = p.materias
    const avisado = pedir(conNombre(abrir(p, a.id), 'Otro nombre'), p, { tipo: 'editar', id: b.id }).panel
    const cancelado = cancelarAviso(avisado)
    expect(cancelado.aviso).toBeNull()
    expect(cancelado.borrador!.nombre).toBe('Otro nombre')
    const r = descartar(avisado, p)
    expect(r.proyecto).toBe(p)
    expect(r.panel.abierta).toEqual({ modo: 'editar', id: b.id })
    expect(r.panel.borrador!.nombre).toBe(b.nombre)
  })

  test('Guardar desde el aviso guarda y después abre la otra', () => {
    const p = sintetico()
    const [a, b] = p.materias
    const avisado = pedir(conNombre(abrir(p, a.id), 'Otro nombre'), p, { tipo: 'editar', id: b.id }).panel
    const r = guardarYSeguir(avisado, p)
    expect(materia(r.proyecto, a.id).nombre).toBe('Otro nombre')
    expect(r.panel.abierta).toEqual({ modo: 'editar', id: b.id })
    expect(r.panel.aviso).toBeNull()
  })

  test('Guardar desde el aviso con efecto: primero la confirmación y, al confirmar, abre la otra', () => {
    const p = sintetico()
    const a = materia(p, 'metodologia-investigacion')
    const b = p.materias.find((m) => m.id !== a.id)!
    const sucio = cambiarBorrador(abrir(p, a.id), { ...borradorDe(datosDe(p, a.id)), ht: String(a.ht + 1) })
    const avisado = pedir(sucio, p, { tipo: 'editar', id: b.id }).panel
    const r = guardarYSeguir(avisado, p)
    expect(r.proyecto).toBe(p)
    expect(r.panel.confirmacion?.tipo).toBe('editar')
    const fin = confirmar(r.panel, p)
    expect(materia(fin.proyecto, a.id).ht).toBe(a.ht + 1)
    expect(fin.panel.abierta).toEqual({ modo: 'editar', id: b.id })
  })
})

describe('guardar, confirmar y quitar', () => {
  test('sin efecto en los grupos aplica directo (renombrar conserva el id)', () => {
    const p = sintetico()
    const r = guardar(conNombre(abrir(p, 'metodologia-investigacion'), '  Metodología  '), p)
    expect(r.panel.confirmacion).toBeNull()
    expect(materia(r.proyecto, 'metodologia-investigacion').nombre).toBe('Metodología')
    expect(r.panel.abierta).toEqual({ modo: 'editar', id: 'metodologia-investigacion' })
    expect(hayCambiosSinGuardar(r.panel, r.proyecto)).toBe(false)
  })

  test('con efecto deja la confirmación con su título y sus líneas; cancelar no cambia nada', () => {
    const p = sintetico()
    const m = materia(p, 'metodologia-investigacion')
    const panel = cambiarBorrador(abrir(p, m.id), { ...borradorDe(datosDe(p, m.id)), ht: String(m.ht + 1) })
    const r = guardar(panel, p)
    expect(r.proyecto).toBe(p)
    expect(tituloOperacion(r.panel.confirmacion!, p)).toEqual({ titulo: `¿Guardar los cambios de ${m.nombre}?`, confirmar: 'Guardar cambios' })
    expect(lineasOperacion(r.panel.confirmacion!, p)[0]).toMatch(/^Cambian sus horas en 931/)
    expect(cancelarConfirmacion(r.panel).confirmacion).toBeNull()
    // Cambiar el borrador quita la confirmación pendiente.
    expect(cambiarBorrador(r.panel, { ...r.panel.borrador!, ht: String(m.ht) }).confirmacion).toBeNull()
  })

  test('un borrador inválido no se guarda: marca los errores', () => {
    const p = sintetico()
    const r = guardar(conNombre(abrir(p, p.materias[0].id), ' '), p)
    expect(r.proyecto).toBe(p)
    expect(r.panel.intento).toBe(true)
    expect(r.panel.confirmacion).toBeNull()
  })

  test('agregar: al confirmar, la materia nueva queda abierta', () => {
    const p = sintetico()
    const panel = pedir(PANEL_MAPA_INICIAL, p, { tipo: 'agregar', semestre: 3 }).panel
    expect(panel.abierta).toEqual({ modo: 'agregar', semestre: 3 })
    expect(nombreAbierta(panel, p)).toBe('la materia nueva')
    const r = guardar(cambiarBorrador(panel, { ...panel.borrador!, nombre: 'Computación Cuántica' }), p)
    expect(tituloOperacion(r.panel.confirmacion!, p)).toEqual({ titulo: '¿Agregar Computación Cuántica?', confirmar: 'Agregar materia' })
    expect(lineasOperacion(r.panel.confirmacion!, p)).toEqual(['Se agrega a 931 y 932 sin profesor (2 asignaciones).'])
    const fin = confirmar(r.panel, p)
    expect(fin.panel.abierta).toEqual({ modo: 'editar', id: 'computacion-cuantica' })
    expect(materia(fin.proyecto, 'computacion-cuantica').optativa).toBeUndefined()
  })

  test('quitar: siempre confirma, con las fijas entre paréntesis, y al confirmar cierra el panel', () => {
    const p = sintetico()
    const r = pedirQuitar(abrir(p, 'metodologia-investigacion'), p)
    expect(tituloOperacion(r.panel.confirmacion!, p).confirmar).toBe('Quitar Metodología de la Investigación')
    expect(lineasOperacion(r.panel.confirmacion!, p)[0]).toBe('Se quita de 931: 2 asignaciones y 1 clase (1 fija).')
    const fin = confirmar(r.panel, p)
    expect(fin.panel).toEqual(PANEL_MAPA_INICIAL)
    expect(fin.proyecto.materias.some((m) => m.id === 'metodologia-investigacion')).toBe(false)
  })

  test('optativa: desmarcarla en el formulario la deja de ser', () => {
    const p = sintetico()
    const conOptativa = { ...p, materias: p.materias.map((m) => (m.id === 'metodologia-investigacion' ? { ...m, optativa: true } : m)) }
    const panel = abrir(conOptativa, 'metodologia-investigacion')
    expect(panel.borrador!.optativa).toBe(true)
    const r = guardar(cambiarBorrador(panel, { ...panel.borrador!, optativa: false }), conOptativa)
    const final = r.panel.confirmacion ? confirmar(r.panel, conOptativa).proyecto : r.proyecto
    expect('optativa' in materia(final, 'metodologia-investigacion')).toBe(false)
  })
})

describe('mover por arrastre y cambios de fuera', () => {
  test('soltar en otra columna abre la materia y pide confirmar el movimiento', () => {
    const p = sintetico()
    const m = p.materias.find((x) => x.semestre === 6 && !x.optativa)!
    const r = pedir(PANEL_MAPA_INICIAL, p, { tipo: 'mover', id: m.id, semestre: 7 })
    expect(r.proyecto).toBe(p)
    expect(r.panel.abierta).toEqual({ modo: 'editar', id: m.id })
    expect(r.panel.borrador!.semestre).toBe(7)
    expect(tituloOperacion(r.panel.confirmacion!, p)).toEqual({ titulo: `¿Mover ${m.nombre} a 7.º semestre?`, confirmar: 'Mover materia' })
    const fin = confirmar(r.panel, p)
    expect(fin.proyecto.grupos.find((g) => g.id === '972')!.materias).toContain(m.id)
    expect(fin.panel.borrador!.semestre).toBe(7)
  })

  test('con cambios sin guardar, soltar otra tarjeta también avisa', () => {
    const p = sintetico()
    const [a, b] = p.materias
    const r = pedir(conNombre(abrir(p, a.id), 'Otro'), p, { tipo: 'mover', id: b.id, semestre: 9 })
    expect(r.panel.aviso).toEqual({ tipo: 'mover', id: b.id, semestre: 9 })
    expect(r.panel.abierta).toEqual({ modo: 'editar', id: a.id })
  })

  test('recargar: toma los datos nuevos de la materia o cierra si ya no existe', () => {
    const p = sintetico()
    const panel = conNombre(abrir(p, 'metodologia-investigacion'), 'Otro')
    const movida = { ...p, materias: p.materias.map((m) => (m.id === 'metodologia-investigacion' ? { ...m, semestre: 4 } : m)) }
    const recargado = recargar(panel, movida)
    expect(recargado.borrador!.semestre).toBe(4)
    expect(recargado.borrador!.nombre).toBe(materia(p, 'metodologia-investigacion').nombre)
    expect(recargar(panel, { ...p, materias: p.materias.filter((m) => m.id !== 'metodologia-investigacion') })).toEqual(PANEL_MAPA_INICIAL)
  })
})
