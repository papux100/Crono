// Prueba de humo de la interfaz sin navegador: carga App con el SSR de Vite y la renderiza a texto
// con los dos ejemplos, en cada pantalla y en las tres vistas de Horarios. Falla si algún render
// lanza un error. No revisa el aspecto visual. En Profesores también edita la disponibilidad (con la
// función pura del pincel) y revisa el aviso, la marca "(modificado)" y la edición desactivada.
//
// Uso: npm run humo

import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

const servidor = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
let fallas = 0
try {
  const { default: App } = await servidor.ssrLoadModule('/src/App.tsx')
  const { TooltipProvider } = await servidor.ssrLoadModule('/src/components/ui/tooltip.tsx')
  const archivo = await servidor.ssrLoadModule('/src/lib/archivo.ts')
  const { useInterfaz } = await servidor.ssrLoadModule('/src/store/interfaz.ts')
  const { useProyecto } = await servidor.ssrLoadModule('/src/store/proyecto.ts')
  const render = (nombre: string) => {
    // En el servidor, Zustand renderiza con el objeto de estado inicial del store: se le copia el actual.
    Object.assign(useInterfaz.getInitialState(), useInterfaz.getState())
    Object.assign(useProyecto.getInitialState(), useProyecto.getState())
    try {
      const html: string = renderToString(createElement(TooltipProvider, null, createElement(App)))
      console.log(`ok     ${nombre} (${html.length} caracteres)`)
      return html
    } catch (e) {
      fallas++
      console.log(`FALLA  ${nombre}: ${e instanceof Error ? e.stack : e}`)
      return ''
    }
  }

  const debeContener = (html: string, texto: string, nombre: string) => {
    if (html.includes(texto)) return console.log(`ok     ${nombre}: contiene "${texto}"`)
    fallas++
    console.log(`FALLA  ${nombre}: no contiene "${texto}"`)
  }
  const noDebeContener = (html: string, texto: string, nombre: string) => {
    if (!html.includes(texto)) return console.log(`ok     ${nombre}: no contiene "${texto}"`)
    fallas++
    console.log(`FALLA  ${nombre}: contiene "${texto}"`)
  }

  for (const ejemplo of ['sintetico', 'publicado'] as const) {
    archivo.cargarEjemplo(ejemplo)
    const ui = useInterfaz.getState()
    for (const pantalla of ['horarios', 'evaluacion', 'ejecutar', 'profesores'] as const) {
      ui.irA(pantalla)
      const html = render(`${ejemplo} · ${pantalla}`)
      if (ejemplo === 'publicado' && pantalla === 'evaluacion') {
        debeContener(html, '128<!-- --> h', 'publicado · evaluación')
        debeContener(html, 'reglas excluidas de los totales', 'publicado · evaluación')
        debeContener(html, 'El horario publicado no trae profesores', 'publicado · evaluación')
        debeContener(html, '952 · Administración de Sistemas Operativos L · A', 'publicado · evaluación')
      }
      if (ejemplo === 'publicado' && pantalla === 'ejecutar') debeContener(html, 'ningún salón cumple capacidad', 'publicado · ejecutar')
      if (ejemplo === 'sintetico' && pantalla === 'ejecutar') debeContener(html, 'Sin errores ni avisos', 'sintético · ejecutar')
      if (ejemplo === 'sintetico' && pantalla === 'profesores') {
        debeContener(html, 'Profesor <!-- -->P01', 'sintético · profesores')
        debeContener(html, 'No disponible', 'sintético · profesores')
        debeContener(html, 'Revisión de disponibilidad', 'sintético · profesores')
        noDebeContener(html, '(modificado)', 'sintético · profesores sin editar')
      }
      if (ejemplo === 'publicado' && pantalla === 'profesores') debeContener(html, 'no tiene profesores', 'publicado · profesores')
    }
    ui.irA('horarios')
    const p = useProyecto.getState().proyecto
    for (const [tipo, id] of [['grupo', p.grupos[0]?.id], ['profesor', p.profesores[0]?.id ?? null], ['salon', p.salones[0]?.id]] as const) {
      ui.verVista(tipo, id ?? null)
      render(`${ejemplo} · horarios por ${tipo} ${id ?? '(ninguno)'}`)
    }
    // Una clase seleccionada en el panel de detalles.
    ui.verVista('grupo', '931')
    ui.seleccionarClase(p.horario[0]?.id ?? null)
    debeContener(render(`${ejemplo} · detalles de ${p.horario[0]?.id}`), 'Violaciones en que participa', `${ejemplo} · detalles`)
  }

  // Corrida terminada simulada: el resumen y la gráfica se renderizan.
  const { ejecutar } = await servidor.ssrLoadModule('/src/algoritmo/memetico.ts')
  archivo.cargarEjemplo('sintetico')
  const resultado = ejecutar(useProyecto.getState().proyecto, { parametros: { semilla: 1, poblacion: 6, generaciones: 3, tipo: 'genetico' } })
  useInterfaz.getState().setCorrida({ estado: 'terminada', resultado, puntos: resultado.historial, ultimo: resultado.historial.at(-1), mensaje: null })
  useInterfaz.getState().irA('ejecutar')
  const html = render('sintético · ejecutar con resultado')
  debeContener(html, 'Terminó:', 'sintético · ejecutar con resultado')
  debeContener(html, 'Mejor: penalización blanda', 'sintético · ejecutar con resultado')

  // Profesores: editar la disponibilidad sobre el horario de esa corrida.
  const { aplicarPincel } = await servidor.ssrLoadModule('/src/lib/pincel.ts')
  type Proyecto = import('../src/modelo/index.ts').Proyecto
  type Profesor = import('../src/modelo/index.ts').Profesor
  const proyectoActual = (): Proyecto => useProyecto.getState().proyecto
  const cambiarProfesor = (id: string, cambio: (p: Profesor) => Profesor) =>
    useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, profesores: p.profesores.map((x) => (x.id === id ? cambio(x) : x)) }))
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  const { horaInicio, horaFin } = proyectoActual().configuracion
  const enHorario = proyectoActual().horario.filter((c) => c.profesor && !c.fija && c.hora >= horaInicio && c.hora + c.duracion <= horaFin)

  // No disponible en la primera hora de una clase: aviso con el botón para ir a Ejecutar.
  const clase = enHorario[0]
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })
  useInterfaz.getState().irA('profesores')
  useInterfaz.getState().verProfesor(clase.profesor)
  cambiarProfesor(clase.profesor!, (p) => ({ ...p, ...aplicarPincel(p, 'ocupado', [[clase.dia, clase.hora]]) }))
  let enProfesores = render(`sintético · profesores ${clase.profesor} con una clase en hora no disponible`)
  debeContener(enProfesores, 'en horas no disponibles', 'profesores · aviso de disponibilidad')
  debeContener(enProfesores, 'Ir a Ejecutar', 'profesores · aviso de disponibilidad')
  debeContener(enProfesores, '(modificado)', 'profesores · barra superior')

  // Máximo de 1 h por día a un profesor con un día de 2 h o más: línea de maxHorasDia.
  const horasDia = new Map<string, number>()
  for (const c of enHorario) horasDia.set(`${c.profesor}|${c.dia}`, (horasDia.get(`${c.profesor}|${c.dia}`) ?? 0) + c.duracion)
  const [conDosHoras] = [...horasDia].find(([, h]) => h >= 2) ?? []
  const idMax = conDosHoras!.split('|')[0]
  useInterfaz.getState().verProfesor(idMax)
  cambiarProfesor(idMax, (p) => ({ ...p, maxHorasDia: 1 }))
  enProfesores = render(`sintético · profesores ${idMax} con máximo de 1 h por día`)
  debeContener(enProfesores, 'por encima del máximo de 1 h por día', 'profesores · aviso de maxHorasDia')

  // Edición desactivada mientras corre el algoritmo.
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  debeContener(render('sintético · profesores con el algoritmo corriendo'), 'El algoritmo está corriendo; la edición se reactiva al terminar.', 'profesores · corriendo')
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Volver a cargar el ejemplo quita la marca.
  archivo.cargarEjemplo('sintetico')
  noDebeContener(render('sintético · profesores recién cargado'), '(modificado)', 'profesores · barra superior al recargar')
} finally {
  await servidor.close()
}
if (fallas) {
  console.log(`\n${fallas} fallas`)
  process.exit(1)
}
console.log('\nSin fallas')
