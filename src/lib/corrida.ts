// Controla el Worker del algoritmo desde la interfaz: lo crea, recibe el progreso y, al terminar,
// pasa el horario al store.

import type { Proyecto } from '@/modelo'
import { CORRIDA_INICIAL, useInterfaz } from '@/store/interfaz'
import { useProyecto } from '@/store/proyecto'
import type { MensajeAlWorker, MensajeDelWorker } from '@/worker/mensajes'

let worker: Worker | null = null
/** Proyecto con el que se lanzó la corrida (para no aplicar el horario a otro proyecto). */
let enviado: Proyecto | null = null

function terminar() {
  worker?.terminate()
  worker = null
  enviado = null
}

export function correr() {
  terminar()
  const proyecto = useProyecto.getState().proyecto
  const ui = useInterfaz.getState()
  enviado = proyecto
  ui.setCorrida({ ...CORRIDA_INICIAL, estado: 'corriendo' })
  ui.setPestana('algoritmo')

  worker = new Worker(new URL('../worker/algoritmo.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (e: MessageEvent<MensajeDelWorker>) => {
    const m = e.data
    const { corrida, setCorrida, setOrigen, seleccionarClase } = useInterfaz.getState()
    if (m.tipo === 'progreso') {
      setCorrida({ puntos: m.puntos.length ? [...corrida.puntos, ...m.puntos] : corrida.puntos, ultimo: m.ultimo })
    } else if (m.tipo === 'fin') {
      const mismo = useProyecto.getState().proyecto === enviado
      if (mismo) {
        useProyecto.getState().actualizar((p) => ({ ...p, horario: m.resultado.horario }))
        setOrigen('corrida')
        seleccionarClase(null)
      }
      setCorrida({
        estado: 'terminada',
        resultado: m.resultado,
        ultimo: m.resultado.historial[m.resultado.historial.length - 1] ?? corrida.ultimo,
        mensaje: mismo ? null : 'El proyecto cambió durante la corrida; el horario no se aplicó.',
      })
      terminar()
    } else {
      setCorrida({ estado: 'error', mensaje: m.mensaje })
      terminar()
    }
  }
  worker.onerror = (e) => {
    useInterfaz.getState().setCorrida({ estado: 'error', mensaje: e.message || 'El Worker del algoritmo falló.' })
    terminar()
  }
  worker.postMessage({ tipo: 'iniciar', proyecto } satisfies MensajeAlWorker)
}

/** Pide detener la corrida; el Worker responde con el mejor horario encontrado. */
export function cancelar() {
  if (!worker) return
  useInterfaz.getState().setCorrida({ estado: 'cancelando' })
  worker.postMessage({ tipo: 'cancelar' } satisfies MensajeAlWorker)
}
