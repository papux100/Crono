import { Button } from '@/components/ui/button'
import { useProyecto } from '@/store/proyecto'

function App() {
  const configuracion = useProyecto((estado) => estado.proyecto.configuracion)

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4">
      <h1 className="text-3xl font-semibold">CRONO</h1>
      <p className="text-muted-foreground">
        {configuracion.carrera} · Periodo {configuracion.periodo}
      </p>
      <Button>Ejecutar</Button>
    </main>
  )
}

export default App
