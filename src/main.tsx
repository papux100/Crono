import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TooltipProvider } from '@/components/ui/tooltip'
import { iniciarProyecto } from '@/lib/archivo'
import { iniciarPreferencias } from '@/store/preferencias'
import './index.css'
import App from './App.tsx'

// Carga el respaldo de localStorage (o el ejemplo sintético) y empieza a respaldar los cambios.
iniciarProyecto()
// Tema (claro, oscuro o el del sistema) y lo demás de Configuración → Preferencias.
iniciarPreferencias()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider>
      <App />
    </TooltipProvider>
  </StrictMode>,
)
