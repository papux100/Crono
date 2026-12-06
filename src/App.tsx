import { BarraSuperior } from '@/componentes/BarraSuperior'
import { MenuLateral } from '@/componentes/MenuLateral'
import { PanelDerecho } from '@/componentes/PanelDerecho'
import { Configuracion } from '@/pantallas/Configuracion'
import { Ejecutar } from '@/pantallas/Ejecutar'
import { Evaluacion } from '@/pantallas/Evaluacion'
import { Grupos } from '@/pantallas/Grupos'
import { Horarios } from '@/pantallas/Horarios'
import { MapaCurricular } from '@/pantallas/MapaCurricular'
import { Restricciones } from '@/pantallas/Restricciones'
import { Profesores } from '@/pantallas/Profesores'
import { Salones } from '@/pantallas/Salones'
import { cn } from '@/lib/utils'
import { useInterfaz } from '@/store/interfaz'

// Diseño general (docs/contexto.md, sección 6): barra superior, menú izquierdo, contenido al centro
// y panel derecho con pestañas Detalles y Algoritmo. La pantalla activa vive en Zustand (sin router).
// Responsivo: desde xl (1280 px) se ven las tres columnas; entre lg y xl el panel derecho es un cajón
// que se abre desde la barra superior (o solo, al abrir un formulario o elegir una clase); debajo de lg
// (tablet vertical y celular) el menú también es un cajón, con el botón de menú de la barra.
function App() {
  const pantalla = useInterfaz((e) => e.pantalla)
  const menuAbierto = useInterfaz((e) => e.menuAbierto)
  const panelAbierto = useInterfaz((e) => e.panelAbierto)
  const setMenuAbierto = useInterfaz((e) => e.setMenuAbierto)
  const setPanelAbierto = useInterfaz((e) => e.setPanelAbierto)
  return (
    <div className="grid h-svh grid-rows-[auto_minmax(0,1fr)] bg-background text-foreground">
      <BarraSuperior />
      <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_20rem]">
        {/* Fondo oscuro detrás de un cajón abierto; un toque lo cierra. */}
        {(menuAbierto || panelAbierto) && (
          <div
            className={cn('fixed inset-0 z-30 bg-black/40', menuAbierto ? 'lg:hidden' : 'xl:hidden')}
            aria-hidden
            onClick={() => (setMenuAbierto(false), setPanelAbierto(false))}
          />
        )}
        <div
          className={cn(
            'fixed inset-y-0 left-0 z-40 flex w-64 max-w-[85vw] bg-background shadow-xl transition-[translate,visibility] lg:visible lg:static lg:z-auto lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none',
            menuAbierto ? 'visible translate-x-0' : 'invisible -translate-x-full',
          )}
        >
          <MenuLateral />
        </div>
        <main className="min-h-0 min-w-0 overflow-auto p-3 sm:p-4">
          {pantalla === 'horarios' && <Horarios />}
          {pantalla === 'evaluacion' && <Evaluacion />}
          {pantalla === 'ejecutar' && <Ejecutar />}
          {pantalla === 'profesores' && <Profesores />}
          {pantalla === 'grupos' && <Grupos />}
          {pantalla === 'salones' && <Salones />}
          {pantalla === 'mapa' && <MapaCurricular />}
          {pantalla === 'restricciones' && <Restricciones />}
          {pantalla === 'configuracion' && <Configuracion />}
        </main>
        <div
          className={cn(
            'fixed inset-y-0 right-0 z-40 flex w-[22rem] max-w-[92vw] flex-col bg-background shadow-xl transition-[translate,visibility] xl:visible xl:static xl:z-auto xl:w-auto xl:max-w-none xl:translate-x-0 xl:shadow-none',
            panelAbierto ? 'visible translate-x-0' : 'invisible translate-x-full',
          )}
        >
          <PanelDerecho />
        </div>
      </div>
    </div>
  )
}

export default App
