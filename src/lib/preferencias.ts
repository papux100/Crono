// Preferencias del navegador (pantalla Configuración): tema y si lo acomodado a mano queda fijo. Se
// guardan en localStorage con su propia clave, no en el proyecto: no marcan "(modificado)" y no las
// cambian Cargar ejemplo, Abrir ni Nuevo proyecto. Funciones puras; el store está en
// `src/store/preferencias.ts`.

export type Tema = 'claro' | 'oscuro' | 'sistema'

export interface Preferencias {
  tema: Tema
  /** Colocar, mover y cambiar salón a mano dejan la clase fija (como siempre). */
  fijarAMano: boolean
}

export const PREFERENCIAS_POR_DEFECTO: Preferencias = { tema: 'claro', fijarAMano: true }

/** Clave en localStorage. El script de `index.html` la lee antes de pintar para poner `.dark`. */
export const CLAVE_PREFERENCIAS = 'crono:preferencias'

export const ADVERTENCIA_SIN_FIJAR =
  'Al volver a ejecutar, el algoritmo reacomoda desde cero todo lo que no esté fijo, incluido lo que muevas a mano. Fija lo que quieras conservar.'

const TEMAS: readonly Tema[] = ['claro', 'oscuro', 'sistema']

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

/** Las preferencias guardadas; lo que falte o no sirva toma su valor por defecto. Nunca lanza. */
export function leerPreferencias(almacen: Almacen | undefined): Preferencias {
  try {
    const crudo: unknown = JSON.parse(almacen?.getItem(CLAVE_PREFERENCIAS) ?? 'null')
    if (!crudo || typeof crudo !== 'object') return { ...PREFERENCIAS_POR_DEFECTO }
    const p = crudo as Partial<Record<keyof Preferencias, unknown>>
    return {
      tema: TEMAS.includes(p.tema as Tema) ? (p.tema as Tema) : PREFERENCIAS_POR_DEFECTO.tema,
      fijarAMano: typeof p.fijarAMano === 'boolean' ? p.fijarAMano : PREFERENCIAS_POR_DEFECTO.fijarAMano,
    }
  } catch {
    return { ...PREFERENCIAS_POR_DEFECTO }
  }
}

/** Guarda las preferencias; si no hay almacenamiento, no pasa nada. */
export function guardarPreferencias(almacen: Almacen | undefined, p: Preferencias): void {
  try {
    almacen?.setItem(CLAVE_PREFERENCIAS, JSON.stringify(p))
  } catch {
    // Sin almacenamiento (modo privado, cuota llena): la app sigue igual.
  }
}

/** Si se ve en oscuro: el tema elegido o, con "Igual que el sistema", lo que dice el sistema. */
export function esOscuro(tema: Tema, sistemaOscuro: boolean): boolean {
  return tema === 'oscuro' || (tema === 'sistema' && sistemaOscuro)
}

/** Pone o quita la clase `.dark` del elemento raíz (`<html>`). */
export function aplicarTema(raiz: { classList: Pick<DOMTokenList, 'toggle'> }, oscuro: boolean): void {
  raiz.classList.toggle('dark', oscuro)
}

/** Color de la barra del navegador en móviles (`<meta name="theme-color">`). */
export const colorDeBarra = (oscuro: boolean) => (oscuro ? '#0a0a0a' : '#0D1E3E')
