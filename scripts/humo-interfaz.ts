// Prueba de humo de la interfaz sin navegador: carga App con el SSR de Vite y la renderiza a texto
// con los dos ejemplos, en cada pantalla y en las tres vistas de Horarios. Falla si algún render
// lanza un error. No revisa el aspecto visual. En Profesores también edita la disponibilidad (con la
// función pura del pincel) y revisa el aviso, la marca "(modificado)" y la edición desactivada. En
// Grupos y asignaciones cambia profesores y revisa el error de Ejecutar, el aviso de choque, Horarios
// y el JSON que se guardaría. Revisa también la búsqueda de las listas y la copia "al abrir" al
// arrancar con el respaldo de un ejemplo.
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
    for (const pantalla of ['horarios', 'evaluacion', 'ejecutar', 'profesores', 'grupos', 'salones', 'mapa'] as const) {
      ui.irA(pantalla)
      const html = render(`${ejemplo} · ${pantalla}`)
      if (ejemplo === 'publicado' && pantalla === 'evaluacion') {
        debeContener(html, '128<!-- --> h', 'publicado · evaluación')
        debeContener(html, 'reglas excluidas de los totales', 'publicado · evaluación')
        debeContener(html, 'El horario publicado no trae profesores', 'publicado · evaluación')
        debeContener(html, '952 · Administración de Sistemas Operativos L · A', 'publicado · evaluación')
      }
      if (pantalla === 'mapa') {
        debeContener(html, 'Mapa curricular', `${ejemplo} · mapa`)
        debeContener(html, '3.º semestre', `${ejemplo} · mapa con columnas`)
        debeContener(html, 'Metodología de la Investigación', `${ejemplo} · mapa con materias`)
        noDebeContener(html, '(modificado)', `${ejemplo} · mapa sin cambios`)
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
      if (ejemplo === 'sintetico' && pantalla === 'profesores') {
        debeContener(html, 'Materias que puede impartir', 'sintético · profesores')
        debeContener(html, 'role="switch" aria-checked="true"', 'sintético · profesores (cualquier materia)')
      }
      if (pantalla === 'salones') {
        debeContener(html, 'Salón <!-- -->', `${ejemplo} · salones`)
        debeContener(html, 'Agregar salón', `${ejemplo} · salones`)
        debeContener(html, 'placeholder="Buscar por id"', `${ejemplo} · salones con búsqueda`)
        // El publicado ya trae laboratorios que no caben: no avisa al abrir.
        noDebeContener(html, 'Recalcular subgrupos', `${ejemplo} · salones sin aviso de subgrupos al abrir`)
        noDebeContener(html, '(modificado)', `${ejemplo} · salones sin cambios`)
      }
      if (pantalla === 'profesores' || pantalla === 'grupos') {
        if (pantalla === 'grupos') debeContener(html, 'placeholder="Buscar por id"', `${ejemplo} · grupos con búsqueda`)
        if (ejemplo === 'sintetico' && pantalla === 'profesores') debeContener(html, 'placeholder="Buscar por id o nombre"', 'sintético · profesores con búsqueda por nombre')
      }
      if (ejemplo === 'sintetico' && pantalla === 'grupos') {
        debeContener(html, 'Grupo <!-- -->931', 'sintético · grupos')
        debeContener(html, 'Metodología de la Investigación', 'sintético · grupos')
        noDebeContener(html, 'no puede impartir', 'sintético · grupos sin errores')
      }
      if (ejemplo === 'publicado' && pantalla === 'grupos') {
        debeContener(html, 'Este proyecto no tiene profesores', 'publicado · grupos')
        noDebeContener(html, 'Sin profesor.', 'publicado · grupos sin marcas por sin profesor')
        noDebeContener(html, 'aria-label="Sin profesor"', 'publicado · grupos sin marcas por sin profesor')
      }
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
    const htmlDetalles = render(`${ejemplo} · detalles de ${p.horario[0]?.id}`)
    debeContener(htmlDetalles, 'Violaciones en que participa', `${ejemplo} · detalles`)
    debeContener(htmlDetalles, 'src="/crono-logo.png" alt="CRONO"', `${ejemplo} · logo en la barra superior`)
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

  // Materias que puede impartir y Grupos y asignaciones, sobre el ejemplo recién cargado con el horario
  // de la corrida (sin las ediciones de disponibilidad de arriba).
  const asig = await servidor.ssrLoadModule('/src/lib/asignaciones.ts')
  const { nombreClase } = await servidor.ssrLoadModule('/src/modelo/index.ts')
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  const correrDesactivado = (html: string) => /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Correr<\/button>/.test(html)
  noDebeContener(render('sintético · grupos sin cambios'), '(modificado)', 'grupos · barra sin cambios')

  // Un profesor con lista vacía: no puede impartir nada de lo que tiene asignado.
  const conProfesor = proyectoActual().asignaciones.find((a) => a.profesor)!
  const idVacio = conProfesor.profesor!
  cambiarProfesor(idVacio, (p) => ({ ...p, materias: [] }))
  useInterfaz.getState().irA('ejecutar')
  let html2 = render(`sintético · ejecutar con ${idVacio} sin materias`)
  debeContener(html2, `${idVacio} no puede impartir`, 'ejecutar · error profesorNoImparte')
  if (correrDesactivado(html2)) console.log('ok     ejecutar · Correr desactivado con el error')
  else (fallas++, console.log('FALLA  ejecutar · Correr no está desactivado con el error'))
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo(conProfesor.grupo)
  html2 = render(`sintético · grupos ${conProfesor.grupo} con ${idVacio} sin materias`)
  debeContener(html2, 'no puede impartir esta materia', 'grupos · fila en rojo')
  debeContener(html2, '(modificado)', 'grupos · barra con materias cambiadas')
  useInterfaz.getState().irA('profesores')
  useInterfaz.getState().verProfesor(idVacio)
  html2 = render(`sintético · profesores ${idVacio} sin materias`)
  debeContener(html2, 'role="switch" aria-checked="false"', 'profesores · interruptor apagado')
  debeContener(html2, 'asignadas no permitidas', 'profesores · asignadas no permitidas')
  // Todas y Ninguna van en el <legend> del fieldset, que no los desactiva: llevan su propio disabled.
  const atajos = (html: string, nombre: string) => {
    const todos = html.match(new RegExp(`<button[^>]*>${nombre}</button>`, 'g')) ?? []
    return { total: todos.length, desactivados: todos.filter((b) => b.includes('disabled=""')).length }
  }
  for (const nombre of ['Todas', 'Ninguna']) {
    const a = atajos(html2, nombre)
    if (a.total > 0 && a.desactivados === 0) console.log(`ok     profesores · ${nombre} activos sin corrida (${a.total})`)
    else (fallas++, console.log(`FALLA  profesores · ${nombre} sin corrida: ${a.desactivados} de ${a.total} desactivados`))
  }
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render(`sintético · profesores ${idVacio} sin materias con el algoritmo corriendo`)
  for (const nombre of ['Todas', 'Ninguna']) {
    const a = atajos(html2, nombre)
    if (a.total > 0 && a.desactivados === a.total) console.log(`ok     profesores · ${nombre} desactivados con la corrida (${a.total})`)
    else (fallas++, console.log(`FALLA  profesores · ${nombre} con la corrida: ${a.desactivados} de ${a.total} desactivados`))
  }
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })
  cambiarProfesor(idVacio, ({ materias: _m, ...resto }) => resto)
  useInterfaz.getState().irA('ejecutar')
  html2 = render('sintético · ejecutar con todas las materias permitidas')
  noDebeContener(html2, 'no puede impartir', 'ejecutar · sin error profesorNoImparte')
  if (!correrDesactivado(html2)) console.log('ok     ejecutar · Correr activo sin errores')
  else (fallas++, console.log('FALLA  ejecutar · Correr desactivado sin errores'))

  // Cambiar el profesor de una clase al de otra clase a la misma hora (de otro grupo): choque.
  const h = proyectoActual().horario
  const solapan = (a: (typeof h)[number], b: (typeof h)[number]) => a.dia === b.dia && a.hora < b.hora + b.duracion && b.hora < a.hora + a.duracion
  const par = h.flatMap((a) => h.filter((b) => b.grupo !== a.grupo && a.profesor && b.profesor && a.profesor !== b.profesor && solapan(a, b)).map((b) => [a, b] as const))[0]
  const [c1, c2] = par
  const nuevo = c1.profesor!
  const nombreMateria = proyectoActual().materias.find((m) => m.id === c2.materia)!.nombre
  const titulo = nombreClase(c2.grupo, nombreMateria, c2.componente, c2.subgrupo)
  useProyecto.getState().actualizar((p: Proyecto) => asig.cambiarProfesorAsignacion(p, { grupo: c2.grupo, materia: c2.materia, componente: c2.componente }, nuevo))
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo(c2.grupo)
  html2 = render(`sintético · grupos ${c2.grupo} con ${titulo} pasada a ${nuevo}`)
  debeContener(html2, 'El horario actual queda con choques de profesor', 'grupos · aviso de choque')
  debeContener(html2, 'Ir a Ejecutar', 'grupos · aviso de choque')
  noDebeContener(html2, 'Estas clases son fijas', 'grupos · aviso sin clases fijas')
  debeContener(html2, '(modificado)', 'grupos · barra con asignación cambiada')
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', c2.grupo)
  debeContener(render(`sintético · horarios del grupo ${c2.grupo}`), `${titulo}\n${c2.salon} · ${nuevo}`, 'horarios por grupo · profesor nuevo')
  useInterfaz.getState().verVista('profesor', nuevo)
  debeContener(render(`sintético · horarios de ${nuevo}`), `title="${titulo}\n`, 'horarios por profesor · clase con el profesor nuevo')
  const guardado = JSON.parse(JSON.stringify(proyectoActual())) as Proyecto
  const ok =
    guardado.horario.filter((c) => c.grupo === c2.grupo && c.materia === c2.materia && c.componente === c2.componente).every((c) => c.profesor === nuevo) &&
    guardado.asignaciones.find((a) => a.grupo === c2.grupo && a.materia === c2.materia && a.componente === c2.componente)?.profesor === nuevo
  if (ok) console.log('ok     guardar · el JSON lleva el profesor nuevo en la asignación y sus clases')
  else (fallas++, console.log('FALLA  guardar · el JSON no lleva el profesor nuevo'))

  // Si todas las clases del choque son fijas, el aviso lo dice.
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: p.horario.map((c) => ({ ...c, fija: true })) }))
  useInterfaz.getState().irA('grupos')
  debeContener(render(`sintético · grupos ${c2.grupo} con el choque entre clases fijas`), 'Estas clases son fijas; volver a ejecutar no lo resuelve.', 'grupos · nota de clases fijas')

  // Al recargar la página con el respaldo de un ejemplo modificado, la copia al abrir es el ejemplo:
  // sigue "(modificado)" y Restablecer está activo.
  const respaldo = archivo.ejemplo('sintetico') as Proyecto
  const idRespaldo = respaldo.profesores[0].id
  respaldo.profesores[0] = { ...respaldo.profesores[0], ocupado: [], prefiereNo: [] }
  archivo.abrirRespaldo({ proyecto: respaldo, origen: 'sintetico' })
  useInterfaz.getState().irA('profesores')
  useInterfaz.getState().verProfesor(idRespaldo)
  html2 = render(`sintético · respaldo con ${idRespaldo} modificado`)
  debeContener(html2, '(modificado)', 'respaldo · barra superior')
  debeContener(html2, 'Desde que se abrió el proyecto cambió: los datos de algún profesor (nombre, disponibilidad o materias).', 'respaldo · título de la marca')
  if (/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Restablecer/.test(html2)) (fallas++, console.log('FALLA  respaldo · Restablecer desactivado'))
  else console.log('ok     respaldo · Restablecer activo')

  // Agregar y quitar profesores (Fase 1).
  const prof = await servidor.ssrLoadModule('/src/lib/profesores.ts')
  const { ConfirmarQuitarProfesor } = await servidor.ssrLoadModule('/src/pantallas/Profesores.tsx')
  archivo.cargarEjemplo('publicado')
  useInterfaz.getState().irA('profesores')
  debeContener(render('publicado · profesores sin profesores'), 'Agregar profesor', 'publicado · profesores con Agregar')
  archivo.cargarEjemplo('sintetico')
  useInterfaz.getState().irA('profesores')
  html2 = render('sintético · profesores con Agregar y Quitar')
  debeContener(html2, 'Agregar profesor', 'profesores · botón Agregar')
  debeContener(html2, 'Quitar profesor', 'profesores · botón Quitar')
  let idNuevo = ''
  useProyecto.getState().actualizar((p: Proyecto) => {
    const r = prof.agregarProfesor(p)
    idNuevo = r.id
    return r.proyecto
  })
  useInterfaz.getState().verProfesor(idNuevo)
  html2 = render(`sintético · profesores con ${idNuevo} agregado`)
  debeContener(html2, `Profesor <!-- -->${idNuevo}`, 'profesores · agregado y seleccionado')
  debeContener(html2, '(modificado)', 'profesores · barra con profesor agregado')
  debeContener(html2, 'se agregaron o quitaron profesores', 'profesores · título con profesor agregado')
  debeContener(html2, 'Este profesor no estaba al abrir el proyecto', 'profesores · Restablecer del agregado')
  if (idNuevo === 'P19') console.log('ok     profesores · el agregado es P19')
  else (fallas++, console.log(`FALLA  profesores · el agregado es ${idNuevo}, no P19`))

  // Quitar un profesor con asignaciones: la confirmación da el conteo; sus asignaciones quedan sin profesor.
  const aQuitar = proyectoActual().asignaciones.find((a) => a.profesor)!
  const idQuitado = aQuitar.profesor!
  const resumenQuitar = prof.resumenQuitarProfesor(proyectoActual(), idQuitado)
  const htmlConfirmar = renderToString(
    createElement(ConfirmarQuitarProfesor, { id: idQuitado, resumen: resumenQuitar, onConfirmar: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlConfirmar, `Tiene ${resumenQuitar.asignaciones} asignaciones`, 'profesores · confirmación con el conteo')
  debeContener(htmlConfirmar, 'quedarán sin profesor', 'profesores · confirmación')
  useProyecto.getState().actualizar((p: Proyecto) => prof.quitarProfesor(p, idQuitado))
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo(aQuitar.grupo)
  html2 = render(`sintético · grupos ${aQuitar.grupo} sin ${idQuitado}`)
  debeContener(html2, 'Sin profesor.', 'grupos · asignación del profesor quitado')
  const guardadoSin = JSON.stringify(proyectoActual())
  if (!guardadoSin.includes(`"${idQuitado}"`)) console.log(`ok     guardar · el JSON ya no nombra a ${idQuitado}`)
  else (fallas++, console.log(`FALLA  guardar · el JSON todavía nombra a ${idQuitado}`))
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  useInterfaz.getState().irA('profesores')
  html2 = render('sintético · profesores con el algoritmo corriendo (agregar y quitar)')
  for (const boton of ['Agregar profesor', 'Quitar profesor']) {
    if (new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2)) console.log(`ok     profesores · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  profesores · ${boton} activo con la corrida`))
  }
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Salones (Fase 2), sobre el sintético con el horario de la corrida corta.
  const sal = await servidor.ssrLoadModule('/src/lib/salones.ts')
  const subg = await servidor.ssrLoadModule('/src/lib/subgrupos.ts')
  const { ConfirmarQuitarSalon } = await servidor.ssrLoadModule('/src/pantallas/Salones.tsx')
  const { AvisoSubgruposVista } = await servidor.ssrLoadModule('/src/componentes/AvisoSubgrupos.tsx')
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  useInterfaz.getState().irA('salones')
  useInterfaz.getState().verSalon('E45-LAB ISYTE')
  html2 = render('sintético · salones E45-LAB ISYTE')
  debeContener(html2, 'Salón <!-- -->E45-LAB ISYTE', 'salones · seleccionado')
  noDebeContener(html2, 'ya no caben en este salón', 'salones · sin aviso antes del cambio')

  // Capacidad bajada a 20: aviso de capacidad, aviso de subgrupos, error en Ejecutar y "(modificado)".
  useProyecto.getState().actualizar((p: Proyecto) => sal.cambiarSalon(p, 'E45-LAB ISYTE', { capacidad: 20 }))
  html2 = render('sintético · salones E45-LAB ISYTE con capacidad 20')
  debeContener(html2, 'con más alumnos que la capacidad', 'salones · aviso de capacidad')
  debeContener(html2, 'Ir a Ejecutar', 'salones · aviso de capacidad')
  debeContener(html2, 'Recalcular subgrupos', 'salones · aviso de subgrupos')
  debeContener(html2, 'pasaría a subgrupos A y B', 'salones · aviso de subgrupos')
  debeContener(html2, '(modificado)', 'salones · barra con capacidad cambiada')
  debeContener(html2, 'cambió: los salones', 'salones · título de la marca')
  useInterfaz.getState().irA('ejecutar')
  html2 = render('sintético · ejecutar con E45-LAB ISYTE de 20')
  debeContener(html2, 'ningún salón cumple capacidad', 'ejecutar · salonQueCumpla tras bajar la capacidad')
  if (correrDesactivado(html2)) console.log('ok     ejecutar · Correr desactivado por salonQueCumpla')
  else (fallas++, console.log('FALLA  ejecutar · Correr activo con salonQueCumpla'))
  const guardadoSalon = JSON.parse(JSON.stringify(proyectoActual())) as Proyecto
  const labGuardado = guardadoSalon.salones.find((x) => x.id === 'E45-LAB ISYTE')
  if (labGuardado?.capacidad === 20 && !('capacidadPorConfirmar' in labGuardado)) console.log('ok     guardar · el JSON lleva la capacidad nueva')
  else (fallas++, console.log('FALLA  guardar · el JSON no lleva la capacidad nueva'))

  // Recalcular: los subgrupos coinciden otra vez y desaparece el error.
  const recalculo = subg.recalcularSubgrupos(proyectoActual())
  useProyecto.getState().actualizar(() => recalculo.proyecto)
  html2 = render('sintético · ejecutar tras recalcular subgrupos')
  noDebeContener(html2, 'ningún salón cumple capacidad', 'ejecutar · sin salonQueCumpla tras recalcular')
  useInterfaz.getState().irA('salones')
  noDebeContener(render('sintético · salones tras recalcular'), 'Recalcular subgrupos', 'salones · sin aviso tras recalcular')
  const htmlResumen = renderToString(
    createElement(AvisoSubgruposVista, {
      proyecto: proyectoActual(),
      diferencias: [],
      nuevas: new Set(),
      resumen: { cambiadas: recalculo.cambiadas.length, clasesQuitadas: recalculo.clasesQuitadas, fijasAfectadas: ['931 · X T'] },
      onRecalcular: () => {},
      onCerrar: () => {},
    }),
  )
  debeContener(htmlResumen, 'Subgrupos recalculados', 'salones · resumen del recálculo')
  debeContener(htmlResumen, 'No se tocaron estas clases fijas', 'salones · fijas afectadas')

  // Agregar un salón.
  useProyecto.getState().actualizar((p: Proyecto) => sal.agregarSalon(p, 'E45-302', 30))
  useInterfaz.getState().verSalon('E45-302')
  debeContener(render('sintético · salones con E45-302 agregado'), 'Salón <!-- -->E45-302', 'salones · agregado')

  // Quitar un salón con una clase fija: la confirmación ofrece reubicarla; al quitarlo, la fija queda en
  // el salón elegido y las no fijas salen del horario.
  const enSalon = proyectoActual().horario.filter((c) => c.salon === 'E45-301')
  const fijaQ = enSalon[0]
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: p.horario.map((c) => (c.id === fijaQ.id ? { ...c, fija: true } : c)) }))
  const elegidos = sal.eleccionesIniciales(proyectoActual(), 'E45-301')
  const htmlQuitar = renderToString(
    createElement(ConfirmarQuitarSalon, { proyecto: proyectoActual(), id: 'E45-301', elegidos, onElegir: () => {}, onConfirmar: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlQuitar, 'Tiene 1 clase fija', 'salones · confirmación con la fija')
  debeContener(htmlQuitar, `${enSalon.length - 1} clases no fijas salen`, 'salones · confirmación con las no fijas')
  const destino = elegidos[fijaQ.id]
  useProyecto.getState().actualizar((p: Proyecto) => sal.quitarSalon(p, 'E45-301', elegidos))
  const tras = proyectoActual()
  const movida = tras.horario.find((c) => c.id === fijaQ.id)
  const okQuitar =
    !!destino && movida?.salon === destino && movida?.fija && movida?.dia === fijaQ.dia && movida?.hora === fijaQ.hora &&
    !tras.horario.some((c) => c.salon === 'E45-301') && !JSON.stringify(tras).includes('"E45-301"')
  if (okQuitar) console.log(`ok     salones · quitar E45-301: la fija pasa a ${destino} y no quedan referencias`)
  else (fallas++, console.log(`FALLA  salones · quitar E45-301 (destino ${destino}, movida ${JSON.stringify(movida)})`))
  useInterfaz.getState().verSalon(null)
  debeContener(render('sintético · salones tras quitar E45-301'), 'Salón <!-- -->', 'salones · tras quitar')

  // Edición desactivada mientras corre el algoritmo.
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · salones con el algoritmo corriendo')
  debeContener(html2, 'El algoritmo está corriendo; la edición se reactiva al terminar.', 'salones · corriendo')
  for (const boton of ['Agregar salón', 'Quitar salón', 'Restablecer']) {
    if (new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2)) console.log(`ok     salones · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  salones · ${boton} activo con la corrida`))
  }
  if (/<input[^>]*type="checkbox"[^>]*disabled=""/.test(html2) && !/<input(?![^>]*disabled="")[^>]*type="checkbox"/.test(html2)) console.log('ok     salones · casillas desactivadas')
  else (fallas++, console.log('FALLA  salones · casillas activas con la corrida'))
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Grupos (Fase 3): crear 931-2, cambiar alumnos y quitar un grupo.
  const grp = await servidor.ssrLoadModule('/src/lib/grupos.ts')
  const { ConfirmarQuitarGrupo, FormularioGrupo } = await servidor.ssrLoadModule('/src/pantallas/Grupos.tsx')
  archivo.cargarEjemplo('sintetico')
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('931')
  html2 = render('sintético · grupos con Nuevo y Quitar')
  for (const texto of ['Nuevo grupo', 'Quitar grupo', 'id="grupo-alumnos"', '(sale de la clave)']) debeContener(html2, texto, 'grupos · controles')
  const htmlFormulario = renderToString(
    createElement(FormularioGrupo, { proyecto: proyectoActual(), deshabilitado: false, onCrear: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlFormulario, '931-2', 'grupos · formulario con la clave propuesta')
  debeContener(htmlFormulario, 'Crear grupo', 'grupos · formulario')
  let idGrupo = ''
  useProyecto.getState().actualizar((p: Proyecto) => {
    const r = grp.crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 30 })
    idGrupo = r.id
    return r.proyecto
  })
  useInterfaz.getState().verGrupo(idGrupo)
  html2 = render(`sintético · grupos con ${idGrupo} creado`)
  debeContener(html2, 'Grupo <!-- -->931-2', 'grupos · creado y seleccionado')
  debeContener(html2, '(modificado)', 'grupos · barra con grupo creado')
  debeContener(html2, 'los grupos', 'grupos · título de la marca')
  debeContener(html2, 'Sin profesor.', 'grupos · asignaciones del grupo nuevo sin profesor')
  const lista = html2.slice(html2.indexOf('aria-label="Grupos"'))
  const posiciones = ['>931<', '>931-2<', '>932<'].map((t) => lista.indexOf(t))
  if (posiciones.every((x, i) => x >= 0 && (i === 0 || x > posiciones[i - 1]))) console.log('ok     grupos · 931-2 aparece después de 931 y antes de 932')
  else (fallas++, console.log(`FALLA  grupos · orden de 931, 931-2 y 932: ${posiciones.join(', ')}`))
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', '931-2')
  render('sintético · horarios del grupo 931-2')
  useInterfaz.getState().irA('ejecutar')
  debeContener(render('sintético · ejecutar con 931-2'), 'componentes sin profesor', 'ejecutar · aviso por el grupo nuevo sin profesor')

  // Cambiar los alumnos del 931 a 30: sus laboratorios ya no caben enteros en E45-LAB ISYTE (26).
  useProyecto.getState().actualizar((p: Proyecto) => grp.cambiarAlumnos(p, '931', 30))
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('931')
  html2 = render('sintético · grupos 931 con 30 alumnos')
  debeContener(html2, 'Recalcular subgrupos', 'grupos · aviso de subgrupos al cambiar alumnos')
  debeContener(html2, 'value="30"', 'grupos · alumnos nuevos')

  // Quitar el 931: la confirmación avisa la clase fija; al quitarlo no quedan referencias.
  const resumenGrupo = grp.resumenQuitarGrupo(proyectoActual(), '931')
  const htmlQuitarGrupo = renderToString(
    createElement(ConfirmarQuitarGrupo, { id: '931', resumen: resumenGrupo, onConfirmar: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlQuitarGrupo, '1 fija incluida', 'grupos · confirmación con la fija')
  debeContener(htmlQuitarGrupo, 'Actividades ISyTE', 'grupos · confirmación con la restricción')
  useProyecto.getState().actualizar((p: Proyecto) => grp.quitarGrupo(p, '931'))
  useInterfaz.getState().verGrupo('931-2')
  render('sintético · grupos sin 931')
  if (!JSON.stringify(proyectoActual()).includes('"931"')) console.log('ok     guardar · el JSON ya no nombra al 931')
  else (fallas++, console.log('FALLA  guardar · el JSON todavía nombra al 931'))

  // Edición desactivada mientras corre el algoritmo.
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · grupos con el algoritmo corriendo')
  for (const boton of ['Nuevo grupo', 'Quitar grupo']) {
    if (new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2)) console.log(`ok     grupos · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  grupos · ${boton} activo con la corrida`))
  }
  if (/<input[^>]*id="grupo-alumnos"[^>]*disabled=""|<input[^>]*disabled=""[^>]*id="grupo-alumnos"/.test(html2)) console.log('ok     grupos · alumnos desactivado con la corrida')
  else (fallas++, console.log('FALLA  grupos · alumnos activo con la corrida'))
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Fijar y desfijar (Fase 4), sobre el sintético con el horario de la corrida corta.
  const fij = await servidor.ssrLoadModule('/src/lib/fijas.ts')
  const { FijarClaseVista } = await servidor.ssrLoadModule('/src/componentes/PanelDerecho.tsx')
  const { AvisoDesfijadas } = await servidor.ssrLoadModule('/src/pantallas/Horarios.tsx')
  const textoFuera = '931 · Metodología de la Investigación T está desfijada y fuera del horario; ejecuta para reacomodarla.'
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  const virtual = proyectoActual().horario.find((c) => c.fija)!
  const noFija = proyectoActual().horario.find((c) => c.grupo === '931' && !c.fija)!
  const total931 = proyectoActual().horario.filter((c) => c.grupo === '931').length
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', '931')
  useInterfaz.getState().seleccionarClase(noFija.id)
  html2 = render('sintético · horarios 931 con una clase no fija seleccionada')
  debeContener(html2, 'Fijar todas las de este grupo', 'horarios · fijar todas')
  debeContener(html2, 'Desfijar todas las de este grupo', 'horarios · desfijar todas')
  debeContener(html2, `1<!-- --> de <!-- -->${total931}<!-- --> clases fijas`, 'horarios · conteo de fijas')
  debeContener(html2, 'lo no fijo se acomoda desde cero', 'horarios · nota del modo corrección')
  // Ver el 931 no avisa nada mientras no se desfije.
  noDebeContener(html2, 'Si desfijas', 'horarios · sin aviso previo de la virtual')
  noDebeContener(html2, 'dejará de ser en línea', 'horarios · sin aviso de en línea')
  noDebeContener(html2, 'está desfijada y fuera del horario', 'horarios · sin aviso de desfijada')
  debeContener(html2, 'aria-label="Fija"', 'horarios · candado en la fija')
  debeContener(html2, 'border-dashed', 'horarios · contorno punteado en la fija')
  debeContener(html2, '</svg> <!-- -->Fijar</button>', 'detalles · botón Fijar')
  noDebeContener(html2, '(modificado)', 'horarios · sin cambios')

  // Fijar la clase seleccionada: Desfijar en el panel y "(modificado)" por las fijas.
  useProyecto.getState().actualizar((p: Proyecto) => fij.fijarClases(p, [noFija.id], true))
  html2 = render('sintético · horarios 931 con la clase fijada')
  debeContener(html2, '</svg> <!-- -->Desfijar</button>', 'detalles · botón Desfijar')
  debeContener(html2, '(modificado)', 'horarios · barra con una clase fijada')
  debeContener(html2, 'cambió: las clases fijas', 'horarios · título de la marca')
  debeContener(html2, `2<!-- --> de <!-- -->${total931}<!-- --> clases fijas`, 'horarios · conteo tras fijar')

  // La clase virtual seleccionada y fija: sin aviso antes de desfijarla, y Desfijar activo.
  useInterfaz.getState().seleccionarClase(virtual.id)
  html2 = render('sintético · detalles de la clase virtual')
  noDebeContener(html2, 'dejará de ser en línea', 'detalles · sin aviso antes de desfijar')
  if (/<button(?![^>]*disabled="")[^>]*>(?:(?!<\/button>).)*Desfijar<\/button>/.test(html2)) console.log('ok     detalles · Desfijar activo en la virtual')
  else (fallas++, console.log('FALLA  detalles · Desfijar desactivado en la virtual'))

  // El aviso de Detalles después de presionar Desfijar (estado local: se renderiza la vista con el aviso).
  const htmlAvisoDetalles = renderToString(
    createElement(FijarClaseVista, { fija: false, aviso: fij.avisoAlDesfijar(proyectoActual(), virtual), deshabilitado: false, onCambiar: () => {} }),
  )
  debeContener(
    htmlAvisoDetalles,
    'Al volver a ejecutar, el algoritmo la pondrá en un salón físico dentro del horario y dejará de ser en línea. Mientras no ejecutes, la evaluación la marca fuera de horario.',
    'detalles · aviso tras desfijar la virtual',
  )
  noDebeContener(
    renderToString(createElement(FijarClaseVista, { fija: true, aviso: null, deshabilitado: false, onCambiar: () => {} })),
    'Al volver a ejecutar, el algoritmo',
    'detalles · sin aviso en una fija',
  )

  // El aviso de una sola vez de "Desfijar todas".
  const htmlEnLinea = renderToString(createElement(AvisoDesfijadas, { clases: ['931 · Metodología de la Investigación T'], onCerrar: () => {} }))
  debeContener(htmlEnLinea, 'Al volver a ejecutar, 931 · Metodología de la Investigación T dejará de ser en línea', 'horarios · aviso tras desfijar todas')
  debeContener(htmlEnLinea, 'Entendido', 'horarios · aviso con Entendido')
  if (renderToString(createElement(AvisoDesfijadas, { clases: [], onCerrar: () => {} })) === '') console.log('ok     horarios · sin clases en línea, sin aviso')
  else (fallas++, console.log('FALLA  horarios · aviso sin clases en línea'))

  // Desfijada y fuera del horario: aviso en Horarios (en cualquier vista) hasta volver a fijarla o ejecutar.
  useProyecto.getState().actualizar((p: Proyecto) => fij.fijarClases(p, [virtual.id], false))
  debeContener(render('sintético · horarios 931 con la virtual desfijada'), textoFuera, 'horarios · virtual desfijada y fuera')
  useInterfaz.getState().verVista('salon', proyectoActual().salones[0].id)
  debeContener(render('sintético · horarios por salón con la virtual desfijada'), textoFuera, 'horarios · aviso en otra vista')
  useInterfaz.getState().verVista('grupo', '931')
  useProyecto.getState().actualizar((p: Proyecto) => fij.fijarClases(p, [virtual.id], true))
  noDebeContener(render('sintético · horarios 931 con la virtual fijada otra vez'), textoFuera, 'horarios · aviso fuera al volver a fijar')
  useProyecto.getState().actualizar((p: Proyecto) => fij.fijarClases(p, [virtual.id], false))
  const reacomodado = ejecutar(proyectoActual(), { parametros: { semilla: 1, poblacion: 4, generaciones: 1, tipo: 'genetico' } })
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: reacomodado.horario }))
  noDebeContener(render('sintético · horarios 931 tras ejecutar'), textoFuera, 'horarios · aviso fuera al ejecutar')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))

  // Fijar todas: el JSON las lleva fijas; desfijar todas deja la virtual también desfijada.
  useProyecto.getState().actualizar((p: Proyecto) => fij.fijarClases(p, fij.clasesDelGrupo(p, '931', true).map((c: { id: string }) => c.id), true))
  if (JSON.parse(JSON.stringify(proyectoActual())).horario.filter((c: { grupo: string; fija: boolean }) => c.grupo === '931').every((c: { fija: boolean }) => c.fija))
    console.log('ok     guardar · las clases del 931 van fijas en el JSON')
  else (fallas++, console.log('FALLA  guardar · no todas las del 931 van fijas'))
  useProyecto.getState().actualizar((p: Proyecto) => fij.fijarClases(p, fij.clasesDelGrupo(p, '931', false).map((c: { id: string }) => c.id), false))
  html2 = render('sintético · horarios 931 con todo desfijado')
  debeContener(html2, `0<!-- --> de <!-- -->${total931}<!-- --> clases fijas`, 'horarios · desfijar todas')
  debeContener(html2, textoFuera, 'horarios · virtual desfijada con desfijar todas')

  // Desactivado mientras corre el algoritmo.
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · horarios con el algoritmo corriendo')
  for (const boton of ['Fijar todas las de este grupo', 'Fijar']) {
    if (new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2)) console.log(`ok     horarios · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  horarios · ${boton} activo con la corrida`))
  }
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Nombres de profesor, carrera y periodo (nuevas funcionalidades, Fase 1), sobre el sintético con el
  // horario de la corrida corta.
  const prf = await servidor.ssrLoadModule('/src/lib/profesores.ts')
  const dpr = await servidor.ssrLoadModule('/src/lib/proyecto.ts')
  const { DatosProyectoEditor } = await servidor.ssrLoadModule('/src/componentes/BarraSuperior.tsx')
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  const deAna = proyectoActual().horario.find((c) => c.grupo === '931' && c.profesor)!
  const ana = deAna.profesor!
  const conNombre = `${ana} · Ana Prueba`
  useProyecto.getState().actualizar((p: Proyecto) => prf.cambiarNombreProfesor(p, ana, '  Ana Prueba '))
  useInterfaz.getState().irA('profesores')
  useInterfaz.getState().verProfesor(ana)
  html2 = render('sintético · profesores con nombre')
  debeContener(html2, `Profesor <!-- -->${conNombre}`, 'profesores · título con nombre')
  debeContener(html2, 'value="Ana Prueba"', 'profesores · campo Nombre')
  debeContener(html2, 'Ana Prueba</span>', 'profesores · nombre en la lista')
  debeContener(html2, '(modificado)', 'profesores · barra con nombre')
  debeContener(html2, 'cambió: los datos de algún profesor (nombre, disponibilidad o materias)', 'profesores · título de la marca con nombre')
  if (/<button(?![^>]*disabled="")[^>]*>(?:(?!<\/button>).)*Restablecer<\/button>/.test(html2)) console.log('ok     profesores · Restablecer activo con el nombre')
  else (fallas++, console.log('FALLA  profesores · Restablecer desactivado con el nombre'))
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', '931')
  useInterfaz.getState().seleccionarClase(deAna.id)
  html2 = render('sintético · horarios 931 con nombre de profesor')
  debeContener(html2, conNombre, 'horarios · tarjeta y detalles con nombre')
  useInterfaz.getState().verVista('profesor', ana)
  debeContener(render('sintético · horarios por profesor con nombre'), conNombre, 'horarios · vista por profesor con nombre')
  // Que no pueda impartir sus materias: Grupos y la validación de Ejecutar lo nombran con su nombre.
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, profesores: p.profesores.map((x) => (x.id === ana ? { ...x, materias: [] } : x)) }))
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('931')
  debeContener(render('sintético · grupos con nombre de profesor'), `${conNombre}<!-- --> no puede impartir esta materia.`, 'grupos · error con nombre')
  useInterfaz.getState().irA('ejecutar')
  debeContener(render('sintético · ejecutar con nombre de profesor'), `${conNombre} no puede impartir`, 'ejecutar · validación con nombre')
  if (JSON.parse(JSON.stringify(proyectoActual())).profesores.find((x: { id: string }) => x.id === ana).nombre === 'Ana Prueba')
    console.log('ok     guardar · el JSON lleva el nombre sin espacios')
  else (fallas++, console.log('FALLA  guardar · el JSON no lleva el nombre'))

  // Carrera y periodo: el editor y la barra.
  const htmlEditor = renderToString(createElement(DatosProyectoEditor, { inicial: { carrera: 'ISyTE', periodo: '2026-2' }, onGuardar: () => {}, onCancelar: () => {} }))
  debeContener(htmlEditor, 'aria-label="Carrera"', 'barra · editor con Carrera')
  debeContener(htmlEditor, 'value="2026-2"', 'barra · editor con el periodo')
  debeContener(
    renderToString(createElement(DatosProyectoEditor, { inicial: { carrera: ' ', periodo: '2026-2' }, onGuardar: () => {}, onCancelar: () => {} })),
    'La carrera no puede quedar vacía.',
    'barra · editor con carrera vacía',
  )
  useProyecto.getState().actualizar((p: Proyecto) => dpr.cambiarDatosProyecto(p, { carrera: 'ISC', periodo: '2027-1' }))
  html2 = render('sintético · barra con carrera y periodo editados')
  debeContener(html2, 'ISC<!-- --> · <!-- -->2027-1', 'barra · carrera y periodo nuevos')
  debeContener(html2, 'la carrera o el periodo', 'barra · título de la marca')
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  if (/<button[^>]*disabled=""[^>]*title="Editar carrera y periodo"|<button[^>]*title="Editar carrera y periodo"[^>]*disabled=""/.test(render('sintético · barra con la corrida')))
    console.log('ok     barra · carrera y periodo desactivados con la corrida')
  else (fallas++, console.log('FALLA  barra · carrera y periodo activos con la corrida'))
  useInterfaz.getState().irA('profesores')
  if (/<input[^>]*id="profesor-nombre"[^>]*disabled=""|<input[^>]*disabled=""[^>]*id="profesor-nombre"/.test(render('sintético · profesores con la corrida'))) console.log('ok     profesores · Nombre desactivado con la corrida')
  else (fallas++, console.log('FALLA  profesores · Nombre activo con la corrida'))
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Nuevo proyecto (en blanco y plantilla ISyTE) y Limpiar horario (nuevas funcionalidades, Fase 2).
  const { FormularioNuevoProyecto } = await servidor.ssrLoadModule('/src/componentes/BarraSuperior.tsx')
  const { ConfirmarLimpiarHorario } = await servidor.ssrLoadModule('/src/pantallas/Horarios.tsx')
  const datosNuevos = { carrera: 'ISC', periodo: '2027-1' }
  archivo.cargar(dpr.proyectoNuevo(archivo.ejemplo('sintetico'), datosNuevos, 'blanco'), 'nuevo')
  for (const pantalla of ['horarios', 'evaluacion', 'ejecutar', 'profesores', 'grupos', 'salones', 'mapa'] as const) {
    useInterfaz.getState().irA(pantalla)
    html2 = render(`en blanco · ${pantalla}`)
    if (pantalla === 'mapa') debeContener(html2, 'No hay materias.', 'en blanco · mapa')
    debeContener(html2, 'Proyecto nuevo', `en blanco · ${pantalla} con su origen`)
    noDebeContener(html2, '(modificado)', `en blanco · ${pantalla} sin cambios`)
    if (pantalla === 'grupos') debeContener(html2, 'no tiene grupos ni materias', 'en blanco · grupos')
    if (pantalla === 'salones') debeContener(html2, 'Este proyecto no tiene salones.', 'en blanco · salones')
    if (pantalla === 'profesores') debeContener(html2, 'no tiene profesores', 'en blanco · profesores')
    if (pantalla === 'ejecutar') {
      for (const falta of ['No hay materias: agrégalas en Mapa curricular.', 'No hay grupos: crea uno en Grupos y asignaciones.', 'No hay salones físicos: agrega uno en Salones.'])
        debeContener(html2, falta, 'en blanco · ejecutar explica qué falta')
      if (correrDesactivado(html2)) console.log('ok     en blanco · Correr desactivado')
      else (fallas++, console.log('FALLA  en blanco · Correr activo'))
    }
  }
  useInterfaz.getState().irA('horarios')
  for (const [tipo, texto] of [['grupo', 'No hay grupos en este proyecto'], ['profesor', 'No hay profesores en este proyecto'], ['salon', 'No hay salones en este proyecto']] as const) {
    useInterfaz.getState().verVista(tipo, null)
    debeContener(render(`en blanco · horarios por ${tipo}`), texto, `en blanco · horarios por ${tipo}`)
  }
  useInterfaz.getState().verVista('grupo', null)
  if (proyectoActual().configuracion.carrera === 'ISC' && proyectoActual().materias.length === 0 && proyectoActual().salones.length === 0)
    console.log('ok     en blanco · solo la configuración, con la carrera nueva')
  else (fallas++, console.log('FALLA  en blanco · no está vacío'))

  // Plantilla ISyTE: materias, salones y restricciones; un grupo nuevo entra solo a Actividades ISyTE.
  archivo.cargar(dpr.proyectoNuevo(archivo.ejemplo('sintetico'), datosNuevos, 'plantilla'), 'nuevo')
  const sint = archivo.ejemplo('sintetico')
  if (proyectoActual().materias.length === sint.materias.length && proyectoActual().salones.length === sint.salones.length && proyectoActual().grupos.length === 0)
    console.log('ok     plantilla · materias y salones del sintético, sin grupos')
  else (fallas++, console.log('FALLA  plantilla · contenido inesperado'))
  useProyecto.getState().actualizar((p: Proyecto) => grp.crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 25 }).proyecto)
  const actividades = proyectoActual().restricciones.find((r) => r.id === 'actividades-isyte-matutino')!
  if (actividades.aplicaA.tipo === 'grupos' && actividades.aplicaA.ids.join() === '931') console.log('ok     plantilla · 931 entra a Actividades ISyTE matutino')
  else (fallas++, console.log('FALLA  plantilla · 931 no entró a Actividades ISyTE matutino'))
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('931')
  debeContener(render('plantilla · grupos con 931'), 'Proyecto nuevo<!-- --> (modificado)', 'plantilla · (modificado) tras crear un grupo')

  // El respaldo de un proyecto nuevo conserva su base y los cambios sin guardar al recargar.
  const respaldoNuevo = JSON.parse(JSON.stringify(archivo.respaldoActual()))
  archivo.cargarEjemplo('sintetico')
  archivo.abrirRespaldo(respaldoNuevo)
  debeContener(render('plantilla · respaldo recargado'), 'Proyecto nuevo<!-- --> (modificado)', 'respaldo · proyecto nuevo sigue modificado')
  if (archivo.haySinGuardar()) console.log('ok     respaldo · sigue con cambios sin guardar')
  else (fallas++, console.log('FALLA  respaldo · perdió los cambios sin guardar'))

  // El formulario, con y sin cambios sin guardar.
  const htmlNuevo = renderToString(
    createElement(FormularioNuevoProyecto, { inicial: datosNuevos, sinGuardar: true, onGuardar: () => {}, onCrear: () => {}, onCancelar: () => {} }),
  )
  for (const texto of ['Plantilla ISyTE', 'En blanco', 'Hay cambios sin guardar', 'Guardar antes', 'Crear proyecto', 'value="2027-1"'])
    debeContener(htmlNuevo, texto, 'nuevo proyecto · formulario')
  noDebeContener(
    renderToString(createElement(FormularioNuevoProyecto, { inicial: datosNuevos, sinGuardar: false, onGuardar: () => {}, onCrear: () => {}, onCancelar: () => {} })),
    'Hay cambios sin guardar',
    'nuevo proyecto · sin aviso si no hay cambios',
  )
  archivo.cargarEjemplo('sintetico')
  if (!archivo.haySinGuardar()) console.log('ok     nuevo proyecto · recién cargado no tiene cambios sin guardar')
  else (fallas++, console.log('FALLA  nuevo proyecto · recién cargado con cambios sin guardar'))

  // Limpiar horario: la confirmación con el conteo y el horario solo con las fijas.
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  const resumenLimpio = dpr.resumenLimpiar(proyectoActual())
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', '931')
  html2 = render('sintético · horarios con Limpiar horario')
  if (/<button(?![^>]*disabled="")[^>]*>(?:(?!<\/button>).)*Limpiar horario<\/button>/.test(html2)) console.log('ok     horarios · Limpiar horario activo')
  else (fallas++, console.log('FALLA  horarios · Limpiar horario desactivado'))
  debeContener(
    renderToString(createElement(ConfirmarLimpiarHorario, { resumen: resumenLimpio, onConfirmar: () => {}, onCancelar: () => {} })),
    `Se quitarán ${resumenLimpio.quitadas} clases no fijas de todo el horario (todos los grupos). La clase fija se queda.`,
    'horarios · confirmación de limpiar',
  )
  useProyecto.getState().actualizar(dpr.limpiarHorario)
  if (JSON.parse(JSON.stringify(proyectoActual())).horario.every((c: { fija: boolean }) => c.fija) && proyectoActual().horario.length === resumenLimpio.fijas)
    console.log('ok     guardar · tras limpiar solo quedan las fijas')
  else (fallas++, console.log('FALLA  guardar · quedaron clases no fijas'))
  html2 = render('sintético · horarios limpio')
  if (/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Limpiar horario<\/button>/.test(html2)) console.log('ok     horarios · Limpiar horario desactivado sin no fijas')
  else (fallas++, console.log('FALLA  horarios · Limpiar horario activo sin no fijas'))
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · barra y horarios con la corrida')
  for (const boton of ['Limpiar horario', 'Nuevo proyecto']) {
    if (new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2)) console.log(`ok     ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  ${boton} activo con la corrida`))
  }
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Mapa curricular: agregar, editar y quitar materias (nuevas funcionalidades, Fase 3).
  const mat = await servidor.ssrLoadModule('/src/lib/materias.ts')
  const { FormularioMateria, ConfirmarCambioMapa } = await servidor.ssrLoadModule('/src/pantallas/MapaCurricular.tsx')
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  useInterfaz.getState().irA('mapa')
  html2 = render('sintético · mapa curricular')
  debeContener(html2, 'HC 1 · HL 0 · HT 2', 'mapa · horas de la tarjeta')
  debeContener(html2, 'Grupos: 931, 932', 'mapa · grupos del semestre')
  debeContener(html2, 'aria-label="Laboratorio en sala de cómputo"', 'mapa · marca de cómputo')
  debeContener(html2, 'aria-label="Agregar materia en 8.º semestre"', 'mapa · agregar en una columna')
  const datosMateria = { nombre: 'Computación Cuántica', semestre: 3, hc: 2, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true }
  const existentes = proyectoActual().materias.map((m) => m.id)
  debeContener(
    renderToString(createElement(FormularioMateria, { inicial: datosMateria, existentes, onGuardar: () => {}, onCancelar: () => {} })),
    'computacion-cuantica',
    'mapa · formulario con el id generado',
  )
  const htmlEditar = renderToString(
    createElement(FormularioMateria, { inicial: proyectoActual().materias[0], id: proyectoActual().materias[0].id, existentes, onGuardar: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlEditar, '(no cambia)', 'mapa · editar con el id fijo')
  debeContener(htmlEditar, '9.º semestre', 'mapa · semestres hasta 9')
  const agregada = mat.agregarMateria(proyectoActual(), datosMateria)
  debeContener(
    renderToString(
      createElement(ConfirmarCambioMapa, {
        titulo: '¿Agregar Computación Cuántica?',
        confirmar: 'Agregar materia',
        lineas: mat.textoEfecto(agregada.efecto, agregada.proyecto),
        onConfirmar: () => {},
        onCancelar: () => {},
      }),
    ),
    'Se agrega a 931 y 932 sin profesor (4 asignaciones).',
    'mapa · confirmación de agregar',
  )
  useProyecto.getState().actualizar((p: Proyecto) => mat.agregarMateria(p, datosMateria).proyecto)
  html2 = render('sintético · mapa con materia nueva')
  debeContener(html2, 'Computación Cuántica', 'mapa · tarjeta nueva')
  debeContener(html2, '(modificado)', 'mapa · barra modificada')
  debeContener(html2, 'cambió: las materias', 'mapa · título de la marca')
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('932')
  html2 = render('sintético · grupos 932 con la materia nueva')
  debeContener(html2, 'Computación Cuántica', 'grupos · materia nueva en 932')
  debeContener(html2, 'Sin profesor.', 'grupos · materia nueva sin profesor')
  if (proyectoActual().asignaciones.filter((a) => a.materia === 'computacion-cuantica').length === 4) console.log('ok     guardar · 4 asignaciones de la materia nueva')
  else (fallas++, console.log('FALLA  guardar · asignaciones de la materia nueva'))
  // Renombrar conserva el id; quitar dice qué se borra (fija incluida).
  useProyecto.getState().actualizar((p: Proyecto) => mat.editarMateria(p, 'computacion-cuantica', { nombre: 'Cómputo Cuántico' }).proyecto)
  useInterfaz.getState().irA('mapa')
  debeContener(render('sintético · mapa con materia renombrada'), 'Cómputo Cuántico', 'mapa · materia renombrada')
  if (proyectoActual().materias.some((m) => m.id === 'computacion-cuantica')) console.log('ok     mapa · renombrar conserva el id')
  else (fallas++, console.log('FALLA  mapa · renombrar cambió el id'))
  const quitada = mat.quitarMateria(proyectoActual(), 'metodologia-investigacion')
  const lineasQuitar = mat.textoEfecto(quitada.efecto, proyectoActual())
  if (/^Se quita de 931: 2 asignaciones y \d+ clases \(1 fija\)\.$/.test(lineasQuitar[0])) console.log(`ok     mapa · confirmación de quitar: ${lineasQuitar[0]}`)
  else (fallas++, console.log(`FALLA  mapa · confirmación de quitar: ${lineasQuitar.join(' | ')}`))
  useProyecto.getState().actualizar((p: Proyecto) => mat.quitarMateria(p, 'metodologia-investigacion').proyecto)
  if (!JSON.stringify(proyectoActual()).includes('metodologia-investigacion')) console.log('ok     guardar · el JSON ya no nombra la materia quitada')
  else (fallas++, console.log('FALLA  guardar · el JSON todavía nombra la materia quitada'))
  noDebeContener(render('sintético · mapa sin metodología'), 'Metodología de la Investigación', 'mapa · materia quitada')
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · mapa con la corrida')
  if (/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Agregar materia<\/button>/.test(html2)) console.log('ok     mapa · Agregar materia desactivado con la corrida')
  else (fallas++, console.log('FALLA  mapa · Agregar materia activo con la corrida'))
  if (/<button[^>]*aria-label="Quitar Lenguaje C"[^>]*disabled=""|<button[^>]*disabled=""[^>]*aria-label="Quitar Lenguaje C"/.test(html2)) console.log('ok     mapa · Quitar desactivado con la corrida')
  else (fallas++, console.log('FALLA  mapa · Quitar activo con la corrida'))
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Mapa curricular: mover materias y semestres por el menú (nuevas funcionalidades, Fase 4).
  const escaparRe = (t: string) => t.replace(/[()]/g, (x) => `\\${x}`)
  const botonActivo = (html: string, etiqueta: string) => new RegExp(`<button(?![^>]*disabled="")[^>]*aria-label="${escaparRe(etiqueta)}"`).test(html)
  const botonInactivo = (html: string, etiqueta: string) =>
    new RegExp(`<button[^>]*disabled=""[^>]*aria-label="${escaparRe(etiqueta)}"|<button[^>]*aria-label="${escaparRe(etiqueta)}"[^>]*disabled=""`).test(html)
  const revisar = (ok: boolean, nombre: string) => (ok ? console.log(`ok     ${nombre}`) : (fallas++, console.log(`FALLA  ${nombre}`)))
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  useInterfaz.getState().irA('mapa')
  html2 = render('sintético · mapa con controles de mover')
  revisar(botonActivo(html2, 'Mover columna a la izquierda (4.º semestre)'), 'mapa · mover columna a la izquierda activo')
  revisar(botonInactivo(html2, 'Mover columna a la izquierda (3.º semestre)'), 'mapa · la primera columna no va más a la izquierda')
  revisar(botonInactivo(html2, 'Quitar 3.º semestre'), 'mapa · no se quita un semestre con grupos')
  debeContener(html2, 'Mover a 7.º semestre', 'mapa · menú Mover a')
  debeContener(html2, 'draggable="true"', 'mapa · tarjetas y columnas arrastrables')
  revisar(/<button(?![^>]*disabled="")[^>]*>(?:(?!<\/button>).)*Agregar semestre<\/button>/.test(html2), 'mapa · Agregar semestre activo hasta 9')
  // Agregar el 9.º (vacío, en la sesión): se puede quitar y ya no se puede agregar otro.
  useInterfaz.getState().setSemestresVacios([9])
  html2 = render('sintético · mapa con el 9.º vacío')
  debeContener(html2, 'aria-label="9.º semestre"', 'mapa · columna 9.º')
  revisar(botonActivo(html2, 'Quitar 9.º semestre'), 'mapa · el 9.º vacío se puede quitar')
  revisar(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Agregar semestre<\/button>/.test(html2), 'mapa · Agregar semestre desactivado en 9')
  noDebeContener(html2, '(modificado)', 'mapa · un semestre vacío no cambia el proyecto')
  // Mover una materia del 6.º al 7.º: sale de 961 y entra a 972.
  const deSexto = proyectoActual().materias.find((m) => m.semestre === 6)!
  const materiaMovida = mat.moverMateria(proyectoActual(), deSexto.id, 7)
  const lineasMover = mat.textoEfecto(materiaMovida.efecto, proyectoActual())
  revisar(lineasMover[0].startsWith('Se agrega a 972 sin profesor') && lineasMover[1].startsWith('Se quita de 961'), `mapa · confirmación de mover: ${lineasMover.join(' ')}`)
  useProyecto.getState().actualizar((p: Proyecto) => mat.moverMateria(p, deSexto.id, 7).proyecto)
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('972')
  debeContener(render('sintético · grupos 972 con la materia movida'), deSexto.nombre, 'grupos · la materia movida entra a 972')
  // Reordenar: la columna 3.º a la derecha intercambia 3.º y 4.º; 931 recibe las de 4.º.
  const columnas = mat.semestresDelMapa(proyectoActual(), [9])
  const reorden = mat.reordenarColumnas(proyectoActual(), columnas, 0, 1)
  const htmlReorden = renderToString(
    createElement(ConfirmarCambioMapa, {
      titulo: '¿Mover la columna?',
      confirmar: 'Mover columna',
      lineas: mat.textoEfectoPorGrupo(reorden.efecto, proyectoActual()),
      onConfirmar: () => {},
      onCancelar: () => {},
    }),
  )
  debeContener(htmlReorden, '931: salen ', 'mapa · confirmación de reordenar por grupo')
  debeContener(htmlReorden, 'sin profesor', 'mapa · confirmación de reordenar con lo que entra')
  const cuarto = proyectoActual().materias.find((m) => m.semestre === 4 && !m.optativa)!
  useProyecto.getState().actualizar((p: Proyecto) => mat.reordenarColumnas(p, columnas, 0, 1).proyecto)
  useInterfaz.getState().verGrupo('931')
  html2 = render('sintético · grupos 931 tras reordenar')
  debeContener(html2, cuarto.nombre, 'grupos · 931 recibe las materias del 4.º')
  debeContener(html2, '(modificado)', 'mapa · barra modificada tras reordenar')
  revisar(proyectoActual().grupos.find((g) => g.id === '931')!.semestre === 3, 'grupos · 931 conserva su semestre')
  // Quitar el 9.º vacío.
  useInterfaz.getState().setSemestresVacios([])
  useInterfaz.getState().irA('mapa')
  noDebeContener(render('sintético · mapa sin el 9.º'), 'aria-label="9.º semestre"', 'mapa · 9.º quitado')
  // Con la corrida, nada se mueve.
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · mapa de mover con la corrida')
  revisar(botonInactivo(html2, 'Mover columna a la derecha (3.º semestre)'), 'mapa · flechas desactivadas con la corrida')
  revisar(/<select[^>]*aria-label="Mover [^"]+ a otro semestre"[^>]*disabled=""/.test(html2), 'mapa · Mover a desactivado con la corrida')
  noDebeContener(html2, 'draggable="true"', 'mapa · nada se arrastra con la corrida')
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
