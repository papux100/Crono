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
import { useInterfaz } from '@/store/interfaz'

// Diseño general (docs/contexto.md, sección 6): barra superior, menú izquierdo, contenido al centro
// y panel derecho con pestañas Detalles y Algoritmo. La pantalla activa vive en Zustand (sin router).
function App() {
  const pantalla = useInterfaz((e) => e.pantalla)
  return (
    <div className="grid h-svh grid-rows-[auto_minmax(0,1fr)] bg-background text-foreground">
      <BarraSuperior />
      <div className="grid min-h-0 grid-cols-[13rem_minmax(0,1fr)_20rem]">
        <MenuLateral />
        <main className="min-h-0 overflow-auto p-4">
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
        <PanelDerecho />
      </div>
    </div>
  )
}

export default App
