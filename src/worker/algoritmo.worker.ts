// Worker del algoritmo: corre `crearCorrida` una generación por paso y cede el turno cada ~50 ms
// para atender el mensaje de cancelar. Manda el progreso en lotes cada ~100 ms: solo las
// generaciones en que mejora el mejor (para la gráfica) y la última (para el contador).

import { crearCorrida, type Corrida, type Progreso } from '@/algoritmo/memetico'
import type { MensajeAlWorker, MensajeDelWorker } from './mensajes'

const enviar = (m: MensajeDelWorker) => (self as unknown as Worker).postMessage(m)

// Ceder el turno con setTimeout deja correr cualquier tarea pendiente (el mensaje de cancelar,
// temporizadores). Se cede cada CADA_MS, no en cada generación: anidado, setTimeout tarda al menos
// 4 ms, y el genético hace cientos de generaciones por segundo.
const CADA_MS = 50
const ceder = () => new Promise<void>((r) => setTimeout(r, 0))

let corrida: Corrida | null = null

async function correr(m: Extract<MensajeAlWorker, { tipo: 'iniciar' }>) {
  try {
    corrida = crearCorrida(m.proyecto)
    let lote: Progreso[] = []
    let anterior: Progreso | null = null
    let ultimo: Progreso | null = null
    let ultimoEnvio = 0
    let ultimaCesion = performance.now()
    while (!corrida.terminada) {
      const p = corrida.paso()
      if (p) {
        if (!anterior || p.mejor.duras !== anterior.mejor.duras || p.mejor.blandas !== anterior.mejor.blandas) lote.push(p)
        anterior = p
        ultimo = p
      }
      const ahora = performance.now()
      if (ultimo && (ahora - ultimoEnvio > 100 || corrida.terminada)) {
        enviar({ tipo: 'progreso', puntos: lote, ultimo })
        lote = []
        ultimoEnvio = ahora
      }
      if (ahora - ultimaCesion > CADA_MS) {
        await ceder()
        ultimaCesion = performance.now()
      }
    }
    enviar({ tipo: 'fin', resultado: corrida.resultado() })
  } catch (e) {
    enviar({ tipo: 'error', mensaje: e instanceof Error ? e.message : String(e) })
  }
}

self.addEventListener('message', (e: MessageEvent<MensajeAlWorker>) => {
  if (e.data.tipo === 'iniciar') void correr(e.data)
  else corrida?.cancelar()
})
