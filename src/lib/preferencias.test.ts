// Pruebas de las preferencias del navegador (Configuración): lectura y escritura en localStorage,
// tema efectivo, la clase .dark y que cargar un proyecto no las toca.
// Uso: npm test

import { describe, expect, test } from 'vitest'
import { usePreferencias } from '../store/preferencias.ts'
import { cargar, cargarEjemplo, ejemplo } from './archivo.ts'
import { aplicarTema, CLAVE_PREFERENCIAS, esOscuro, guardarPreferencias, leerPreferencias, PREFERENCIAS_POR_DEFECTO } from './preferencias.ts'

function almacen(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial))
  return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), datos }
}
const roto = { getItem: () => { throw new Error('sin almacenamiento') }, setItem: () => { throw new Error('sin almacenamiento') } }

describe('leer y guardar', () => {
  test('por defecto: tema claro y fijar lo acomodado a mano', () => {
    expect(PREFERENCIAS_POR_DEFECTO).toEqual({ tema: 'claro', fijarAMano: true })
    expect(leerPreferencias(almacen())).toEqual(PREFERENCIAS_POR_DEFECTO)
    expect(leerPreferencias(undefined)).toEqual(PREFERENCIAS_POR_DEFECTO)
  })

  test('ida y vuelta, con su propia clave', () => {
    const a = almacen()
    guardarPreferencias(a, { tema: 'sistema', fijarAMano: false })
    expect([...a.datos.keys()]).toEqual([CLAVE_PREFERENCIAS])
    expect(leerPreferencias(a)).toEqual({ tema: 'sistema', fijarAMano: false })
  })

  test('JSON inválido o valores raros: lo que no sirve toma su valor por defecto', () => {
    expect(leerPreferencias(almacen({ [CLAVE_PREFERENCIAS]: '{no es json' }))).toEqual(PREFERENCIAS_POR_DEFECTO)
    expect(leerPreferencias(almacen({ [CLAVE_PREFERENCIAS]: '{"tema":"rosa","fijarAMano":false}' }))).toEqual({ tema: 'claro', fijarAMano: false })
    expect(leerPreferencias(almacen({ [CLAVE_PREFERENCIAS]: '{"tema":"oscuro","fijarAMano":"no"}' }))).toEqual({ tema: 'oscuro', fijarAMano: true })
    expect(leerPreferencias(almacen({ [CLAVE_PREFERENCIAS]: '3' }))).toEqual(PREFERENCIAS_POR_DEFECTO)
  })

  test('sin almacenamiento no lanza', () => {
    expect(leerPreferencias(roto)).toEqual(PREFERENCIAS_POR_DEFECTO)
    expect(() => guardarPreferencias(roto, PREFERENCIAS_POR_DEFECTO)).not.toThrow()
  })
})

describe('tema', () => {
  test('esOscuro: el elegido o el del sistema', () => {
    expect(esOscuro('claro', true)).toBe(false)
    expect(esOscuro('oscuro', false)).toBe(true)
    expect(esOscuro('sistema', true)).toBe(true)
    expect(esOscuro('sistema', false)).toBe(false)
  })

  test('aplicarTema pone y quita .dark', () => {
    const clases = new Set<string>()
    const raiz = { classList: { toggle: (c: string, f?: boolean) => (f ? clases.add(c) : clases.delete(c), !!f) } }
    aplicarTema(raiz, true)
    expect(clases.has('dark')).toBe(true)
    aplicarTema(raiz, false)
    expect(clases.has('dark')).toBe(false)
  })
})

describe('no son parte del proyecto', () => {
  test('Cargar ejemplo y abrir un proyecto no cambian las preferencias', () => {
    usePreferencias.getState().setTema('oscuro')
    usePreferencias.getState().setFijarAMano(false)
    cargarEjemplo('publicado')
    cargar(ejemplo('sintetico'), 'archivo')
    expect(usePreferencias.getState()).toMatchObject({ tema: 'oscuro', fijarAMano: false })
    usePreferencias.getState().setTema('claro')
    usePreferencias.getState().setFijarAMano(true)
  })
})
