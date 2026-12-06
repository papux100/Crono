// Prueba de humo de la interfaz sin navegador: carga App con el SSR de Vite y la renderiza a texto
// con los dos ejemplos, en cada pantalla y en las tres vistas de Horarios. Falla si algún render
// lanza un error. No revisa el aspecto visual. En Profesores también edita la disponibilidad (con la
// función pura del pincel) y revisa el aviso, la marca "(modificado)" y la edición desactivada. En
// Grupos y asignaciones cambia profesores y revisa el error de Ejecutar, el aviso de choque, Horarios
// y el JSON que se guardaría. Revisa también la búsqueda de las listas y la copia "al abrir" al
// arrancar con el respaldo de un ejemplo.
//
// Uso: npm run humo

import { readFileSync } from 'node:fs'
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
  const { usePreferencias } = await servidor.ssrLoadModule('/src/store/preferencias.ts')
  const render = (nombre: string) => {
    // En el servidor, Zustand renderiza con el objeto de estado inicial del store: se le copia el actual.
    Object.assign(useInterfaz.getInitialState(), useInterfaz.getState())
    Object.assign(useProyecto.getInitialState(), useProyecto.getState())
    Object.assign(usePreferencias.getInitialState(), usePreferencias.getState())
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

  /** Un componente suelto, con el proveedor de tooltips que pide <Ayuda>. */
  const aislado = (elemento: ReturnType<typeof createElement>): string => renderToString(createElement(TooltipProvider, null, elemento))
  const debeContener = (html: string, texto: string, nombre: string) => {
    if (html.includes(texto)) return console.log(`ok     ${nombre}: contiene "${texto}"`)
    fallas++
    console.log(`FALLA  ${nombre}: no contiene "${texto}"`)
  }
  /** Hay un botón desactivado con ese texto (aunque vaya en un <span>, como en la barra) o con ese aria-label (Agregar y Quitar de las listas). */
  const botonDesactivado = (html: string, boton: string) =>
    (html.match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/g) ?? []).some(
      (b) => /^<button[^>]*disabled=""/.test(b) && (b.includes(`aria-label="${boton}"`) || b.replace(/<[^>]+>/g, '').trim().endsWith(boton)),
    )
  /** El panel derecho (lo último del render: `<aside>`). */
  const panelDe = (html: string) => html.slice(html.lastIndexOf('<aside'))
  const revisarSiempre = (ok: boolean, nombre: string) => (ok ? console.log(`ok     ${nombre}`) : (fallas++, console.log(`FALLA  ${nombre}`)))
  const noDebeContener = (html: string, texto: string, nombre: string) => {
    if (!html.includes(texto)) return console.log(`ok     ${nombre}: no contiene "${texto}"`)
    fallas++
    console.log(`FALLA  ${nombre}: contiene "${texto}"`)
  }
  // Textos de <Ayuda>: van en el aria-label del ícono (y en el tooltip, que no se renderiza cerrado),
  // no como párrafo visible. Se busca un fragmento escapado como lo escribe React.
  const escaparHtml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
  const debeTenerAyuda = (html: string, fragmento: string, nombre: string) => {
    const f = escaparHtml(fragmento)
    const enAyuda = (html.match(/aria-label="Ayuda: [^"]*"/g) ?? []).some((a) => a.includes(f))
    const visible = html.replace(/aria-label="Ayuda: [^"]*"/g, '').includes(f)
    if (enAyuda && !visible) return console.log(`ok     ${nombre}: ayuda "${fragmento}"`)
    fallas++
    console.log(`FALLA  ${nombre}: "${fragmento}" ${enAyuda ? 'también está visible' : 'no está en ninguna ayuda'}`)
  }

  for (const ejemplo of ['sintetico', 'publicado'] as const) {
    archivo.cargarEjemplo(ejemplo)
    const ui = useInterfaz.getState()
    for (const pantalla of ['horarios', 'evaluacion', 'ejecutar', 'profesores', 'grupos', 'salones', 'mapa', 'restricciones', 'configuracion'] as const) {
      ui.irA(pantalla)
      const html = render(`${ejemplo} · ${pantalla}`)
      if (ejemplo === 'publicado' && pantalla === 'evaluacion') {
        debeContener(html, '128<!-- --> h', 'publicado · evaluación')
        debeContener(html, 'reglas excluidas de los totales', 'publicado · evaluación')
        debeContener(html, 'El horario publicado no trae profesores', 'publicado · evaluación')
        debeContener(html, '952 · Administración de Sistemas Operativos L · A', 'publicado · evaluación')
      }
      if (pantalla === 'configuracion') {
        for (const texto of ['Preferencias de este navegador', 'aria-label="Apariencia"', 'aria-label="Edición manual"', 'Cómo se ve CRONO', 'Qué pasa con las clases que colocas', 'Igual que el sistema', 'Fijar lo que acomodo a mano', 'role="switch" aria-checked="true"']) debeContener(html, texto, `${ejemplo} · configuración`)
        noDebeContener(html, 'pronto</span>Configuración', `${ejemplo} · configuración activa en el menú`)
        debeTenerAyuda(html, 'Se guardan en este navegador, no en el proyecto', `${ejemplo} · configuración · ayuda de Preferencias`)
        debeTenerAyuda(html, 'Sigue el modo claro u oscuro del sistema', `${ejemplo} · configuración · ayuda de Igual que el sistema`)
        debeTenerAyuda(html, 'la deja fija: al volver a ejecutar', `${ejemplo} · configuración · ayuda de fijar activado`)
        noDebeContener(html, 'Al volver a ejecutar, el algoritmo reacomoda desde cero', `${ejemplo} · configuración sin advertencia con fijar activado`)
      }
      if (ejemplo === 'sintetico') {
        if (pantalla === 'mapa') debeTenerAyuda(html, 'Clic en una tarjeta para editarla en el panel', 'sintético · mapa · ayuda del título')
        if (pantalla === 'restricciones') debeTenerAyuda(html, 'Rayado: restricción obligatoria', 'sintético · restricciones · ayuda de la semana')
        if (pantalla === 'ejecutar') {
          debeTenerAyuda(html, 'Se guardan en el proyecto.', 'sintético · ejecutar · ayuda de Parámetros')
          debeTenerAyuda(html, 'habrá choques sin importar el algoritmo; que quepa no garantiza', 'sintético · ejecutar · ayuda de disponibilidad por grupo')
          noDebeContener(html, '(condición necesaria)', 'sintético · ejecutar sin "(condición necesaria)"')
          debeContener(html, 'generaciones sin mejora', 'sintético · ejecutar · valores de los parámetros visibles')
        }
        if (pantalla === 'evaluacion') {
          debeTenerAyuda(html, 'Haz clic en un caso para verlo en Horarios.', 'sintético · evaluación · ayuda de los casos')
          noDebeContener(html, 'clic para verlo en Horarios', 'sintético · evaluación sin la instrucción visible')
        }
        if (pantalla === 'profesores') {
          debeContener(html, 'placeholder="Opcional"', 'sintético · profesores · placeholder del nombre')
          debeTenerAyuda(html, 'Se ve junto al código en toda la app', 'sintético · profesores · ayuda del nombre')
          debeTenerAyuda(html, 'Clic o arrastre para pintar casillas', 'sintético · profesores · ayuda del pincel')
        }
        if (pantalla === 'salones') {
          debeTenerAyuda(html, 'Rojo: horas ocupadas por otro programa', 'sintético · salones · ayuda del pincel')
          debeTenerAyuda(html, 'Necesarias para los laboratorios', 'sintético · salones · ayuda de Computadoras')
          debeTenerAyuda(html, 'Sin límite de capacidad ni choques de salón', 'sintético · salones · ayuda de Virtual')
        }
        if (pantalla === 'grupos') debeTenerAyuda(html, 'solo muestra a los profesores que pueden impartirla', 'sintético · grupos · ayuda de Profesor')
        if (pantalla === 'horarios') debeTenerAyuda(html, 'Fijar es el modo corrección', 'sintético · horarios · ayuda de fijar todas')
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
    debeContener(htmlDetalles, 'src="/apple-touch-icon.png"', `${ejemplo} · logo en la barra superior`)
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
  debeContener(html2, 'aria-label="Agregar profesor"', 'profesores · botón Agregar')
  debeContener(html2, 'aria-label="Quitar profesor"', 'profesores · botón Quitar')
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
  const htmlConfirmar = aislado(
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
    if (botonDesactivado(html2, boton)) console.log(`ok     profesores · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  profesores · ${boton} activo con la corrida`))
  }
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Salones (Fase 2), sobre el sintético con el horario de la corrida corta.
  const sal = await servidor.ssrLoadModule('/src/lib/salones.ts')
  const subg = await servidor.ssrLoadModule('/src/lib/subgrupos.ts')
  const { ConfirmarQuitarSalon, agregarSalonDesdePanel, quitarSalonDesdePanel } = await servidor.ssrLoadModule('/src/pantallas/Salones.tsx')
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
  const htmlResumen = aislado(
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

  // Agregar un salón: el formulario sale en el panel; al agregar, queda seleccionado y el panel se cierra.
  noDebeContener(panelDe(render('sintético · salones sin formulario')), 'id="nuevo-salon-id"', 'salones · panel sin formulario')
  useInterfaz.getState().setPanelSalones({ agregando: true, quitando: null })
  html2 = render('sintético · salones con Agregar salón en el panel')
  debeContener(panelDe(html2), 'id="nuevo-salon-id"', 'salones · formulario en el panel')
  debeTenerAyuda(panelDe(html2), 'Se crea como aula con proyector', 'salones · ayuda del formulario en el panel')
  revisarSiempre(html2.split('id="nuevo-salon-id"').length === 2, 'salones · el formulario no sale también en el centro')
  agregarSalonDesdePanel('E45-302', 30)
  html2 = render('sintético · salones con E45-302 agregado')
  debeContener(html2, 'Salón <!-- -->E45-302', 'salones · agregado y seleccionado')
  noDebeContener(panelDe(html2), 'id="nuevo-salon-id"', 'salones · panel cerrado al agregar')

  // Quitar un salón con una clase fija: la confirmación ofrece reubicarla; al quitarlo, la fija queda en
  // el salón elegido y las no fijas salen del horario.
  const enSalon = proyectoActual().horario.filter((c) => c.salon === 'E45-301')
  const fijaQ = enSalon[0]
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: p.horario.map((c) => (c.id === fijaQ.id ? { ...c, fija: true } : c)) }))
  const elegidos = sal.eleccionesIniciales(proyectoActual(), 'E45-301')
  useInterfaz.getState().verSalon('E45-301')
  useInterfaz.getState().setPanelSalones({ agregando: false, quitando: { id: 'E45-301', elegidos } })
  html2 = panelDe(render('sintético · salones con la confirmación de quitar en el panel'))
  debeContener(html2, '¿Quitar el salón E45-301?', 'salones · confirmación de quitar en el panel')
  debeContener(html2, 'Tiene 1 clase fija', 'salones · reubicación de la fija en el panel')
  const htmlQuitar = aislado(
    createElement(ConfirmarQuitarSalon, { proyecto: proyectoActual(), id: 'E45-301', elegidos, onElegir: () => {}, onConfirmar: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlQuitar, 'Tiene 1 clase fija', 'salones · confirmación con la fija')
  debeContener(htmlQuitar, `${enSalon.length - 1} clases no fijas salen`, 'salones · confirmación con las no fijas')
  const destino = elegidos[fijaQ.id]
  quitarSalonDesdePanel({ id: 'E45-301', elegidos })
  const tras = proyectoActual()
  const movida = tras.horario.find((c) => c.id === fijaQ.id)
  const okQuitar =
    !!destino && movida?.salon === destino && movida?.fija && movida?.dia === fijaQ.dia && movida?.hora === fijaQ.hora &&
    !tras.horario.some((c) => c.salon === 'E45-301') && !JSON.stringify(tras).includes('"E45-301"')
  if (okQuitar) console.log(`ok     salones · quitar E45-301: la fija pasa a ${destino} y no quedan referencias`)
  else (fallas++, console.log(`FALLA  salones · quitar E45-301 (destino ${destino}, movida ${JSON.stringify(movida)})`))
  html2 = render('sintético · salones tras quitar E45-301')
  debeContener(html2, 'Salón <!-- -->', 'salones · tras quitar')
  noDebeContener(panelDe(html2), '¿Quitar el salón', 'salones · panel cerrado al quitar')

  // Edición desactivada mientras corre el algoritmo (también el formulario del panel).
  useInterfaz.getState().setPanelSalones({ agregando: true, quitando: null })
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · salones con el algoritmo corriendo')
  debeContener(panelDe(html2), '<fieldset disabled=""', 'salones · formulario del panel desactivado con la corrida')
  debeContener(html2, 'El algoritmo está corriendo; la edición se reactiva al terminar.', 'salones · corriendo')
  for (const boton of ['Agregar salón', 'Quitar salón', 'Restablecer']) {
    if (botonDesactivado(html2, boton)) console.log(`ok     salones · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  salones · ${boton} activo con la corrida`))
  }
  if (/<input[^>]*type="checkbox"[^>]*disabled=""/.test(html2) && !/<input(?![^>]*disabled="")[^>]*type="checkbox"/.test(html2)) console.log('ok     salones · casillas desactivadas')
  else (fallas++, console.log('FALLA  salones · casillas activas con la corrida'))
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Grupos (Fase 3): crear 931-2, cambiar alumnos y quitar un grupo.
  const grp = await servidor.ssrLoadModule('/src/lib/grupos.ts')
  const { ConfirmarQuitarGrupo, FormularioGrupo, crearGrupoDesdePanel, quitarGrupoDesdePanel } = await servidor.ssrLoadModule('/src/pantallas/Grupos.tsx')
  archivo.cargarEjemplo('sintetico')
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('931')
  html2 = render('sintético · grupos con Nuevo y Quitar')
  for (const texto of ['aria-label="Agregar grupo"', 'aria-label="Quitar grupo"', 'id="grupo-alumnos"', '(sale de la clave)']) debeContener(html2, texto, 'grupos · controles')
  const htmlFormulario = aislado(
    createElement(FormularioGrupo, { proyecto: proyectoActual(), deshabilitado: false, onCrear: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlFormulario, '931-2', 'grupos · formulario con la clave propuesta')
  debeContener(htmlFormulario, 'Crear grupo', 'grupos · formulario')
  // "Nuevo grupo" abre el formulario en el panel; al crear, el grupo queda seleccionado y el panel se cierra.
  useInterfaz.getState().setPanelGrupos({ creando: true, quitando: null, agregandoMateria: null, quitandoMateria: null })
  html2 = render('sintético · grupos con Nuevo grupo en el panel')
  debeContener(panelDe(html2), 'Crear grupo', 'grupos · formulario en el panel')
  debeContener(panelDe(html2), '931-2', 'grupos · clave propuesta en el panel')
  debeTenerAyuda(panelDe(html2), 'Lleva las materias marcadas de su semestre', 'grupos · ayuda del formulario en el panel')
  revisarSiempre(html2.split('Crear grupo').length === 2, 'grupos · el formulario no sale también en el centro')
  crearGrupoDesdePanel({ semestre: 3, turno: 'matutino', alumnos: 30 })
  const idGrupo = useInterfaz.getState().grupoEditado
  html2 = render(`sintético · grupos con ${idGrupo} creado`)
  noDebeContener(panelDe(html2), 'Crear grupo', 'grupos · panel cerrado al crear')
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
  const htmlQuitarGrupo = aislado(
    createElement(ConfirmarQuitarGrupo, { id: '931', resumen: resumenGrupo, onConfirmar: () => {}, onCancelar: () => {} }),
  )
  debeContener(htmlQuitarGrupo, '1 fija incluida', 'grupos · confirmación con la fija')
  debeContener(htmlQuitarGrupo, 'Actividades ISyTE', 'grupos · confirmación con la restricción')
  useInterfaz.getState().setPanelGrupos({ creando: false, quitando: '931', agregandoMateria: null, quitandoMateria: null })
  html2 = panelDe(render('sintético · grupos con la confirmación de quitar en el panel'))
  debeContener(html2, '¿Quitar el grupo 931?', 'grupos · confirmación de quitar en el panel')
  debeContener(html2, '1 fija incluida', 'grupos · fija en la confirmación del panel')
  quitarGrupoDesdePanel('931')
  html2 = render('sintético · grupos sin 931')
  noDebeContener(panelDe(html2), '¿Quitar el grupo', 'grupos · panel cerrado al quitar')
  if (useInterfaz.getState().grupoEditado === '931-2') console.log('ok     grupos · al quitar el 931 queda seleccionado el 931-2')
  else (fallas++, console.log(`FALLA  grupos · seleccionado tras quitar: ${useInterfaz.getState().grupoEditado}`))
  if (!JSON.stringify(proyectoActual()).includes('"931"')) console.log('ok     guardar · el JSON ya no nombra al 931')
  else (fallas++, console.log('FALLA  guardar · el JSON todavía nombra al 931'))

  // Edición desactivada mientras corre el algoritmo (también el formulario del panel).
  useInterfaz.getState().setPanelGrupos({ creando: true, quitando: null, agregandoMateria: null, quitandoMateria: null })
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · grupos con el algoritmo corriendo')
  debeContener(panelDe(html2), '<fieldset disabled=""', 'grupos · formulario del panel desactivado con la corrida')
  for (const boton of ['Agregar grupo', 'Quitar grupo']) {
    if (botonDesactivado(html2, boton)) console.log(`ok     grupos · ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  grupos · ${boton} activo con la corrida`))
  }
  if (/<input[^>]*id="grupo-alumnos"[^>]*disabled=""|<input[^>]*disabled=""[^>]*id="grupo-alumnos"/.test(html2)) console.log('ok     grupos · alumnos desactivado con la corrida')
  else (fallas++, console.log('FALLA  grupos · alumnos activo con la corrida'))
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Materias por grupo: quitar Metodología del 931, agregar una optativa y crear un grupo con una materia desmarcada.
  {
    const MET = 'metodologia-investigacion'
    const matG = await servidor.ssrLoadModule('/src/lib/materias.ts')
    const { ConfirmarQuitarMateria, quitarMateriaDesdePanel, agregarMateriasDesdePanel } = await servidor.ssrLoadModule('/src/pantallas/Grupos.tsx')
    const { PANEL_GRUPOS_INICIAL } = await servidor.ssrLoadModule('/src/store/interfaz.ts')
    const panelG = (cambio: object) => useInterfaz.getState().setPanelGrupos({ ...PANEL_GRUPOS_INICIAL, ...cambio })
    archivo.cargarEjemplo('sintetico')
    useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
    useInterfaz.getState().irA('grupos')
    // El 932 no lleva Metodología: aviso informativo. El 931 la lleva: sin aviso.
    useInterfaz.getState().verGrupo('932')
    html2 = render('sintético · grupos 932 sin Metodología')
    debeContener(html2, 'No lleva: <!-- -->Metodología de la Investigación', 'materias del grupo · aviso de la obligatoria que falta en 932')
    noDebeContener(html2, 'no puede impartir', 'materias del grupo · el aviso no es error')
    useInterfaz.getState().verGrupo('931')
    html2 = render('sintético · grupos 931 con controles de materias')
    noDebeContener(html2, 'No lleva:', 'materias del grupo · 931 sin aviso')
    debeContener(html2, 'Agregar materia al grupo', 'materias del grupo · botón agregar')
    debeContener(html2, 'Quitar del grupo', 'materias del grupo · botón quitar')
    debeContener(html2, 'aria-label="Quitar Metodología de la Investigación del grupo"', 'materias del grupo · quitar por materia')
    useInterfaz.getState().irA('horarios')
    useInterfaz.getState().verVista('grupo', '931')
    debeContener(render('sintético · horarios 931 con Metodología'), 'Metodología de la Investigación', 'materias del grupo · Metodología en Horarios antes de quitarla')

    // Quitar Metodología del 931: confirmación en el panel con lo que se borra (la fija virtual incluida).
    const clasesMet = proyectoActual().horario.filter((c) => c.grupo === '931' && c.materia === MET).length
    useInterfaz.getState().irA('grupos')
    panelG({ quitandoMateria: { grupo: '931', materia: MET } })
    html2 = panelDe(render('sintético · confirmación de quitar Metodología del 931'))
    debeContener(html2, '¿Quitar Metodología de la Investigación del 931?', 'materias del grupo · confirmación en el panel')
    debeContener(html2, '2 asignaciones', 'materias del grupo · asignaciones que se borran')
    debeContener(html2, `${clasesMet} clases`, 'materias del grupo · clases que se borran')
    debeContener(html2, '1 fija incluida', 'materias del grupo · la fija en la confirmación')
    debeContener(
      aislado(createElement(ConfirmarQuitarMateria, { grupo: '931', nombre: 'X', resumen: { asignaciones: 1, clases: 0, fijas: 0 }, onConfirmar: () => {}, onCancelar: () => {} })),
      '1 asignación',
      'materias del grupo · confirmación en singular',
    )
    quitarMateriaDesdePanel('931', MET)
    html2 = render('sintético · grupos 931 sin Metodología')
    noDebeContener(panelDe(html2), '¿Quitar Metodología', 'materias del grupo · panel cerrado al quitar')
    noDebeContener(html2, 'aria-label="Quitar Metodología de la Investigación del grupo"', 'materias del grupo · Metodología fuera de la tabla')
    debeContener(html2, 'No lleva: <!-- -->Metodología de la Investigación', 'materias del grupo · 931 avisa que ya no la lleva')
    debeContener(html2, '(modificado)', 'materias del grupo · barra con la materia quitada')
    revisarSiempre(!proyectoActual().asignaciones.some((a) => a.grupo === '931' && a.materia === MET), 'materias del grupo · sin asignaciones de Metodología en el 931')
    revisarSiempre(!proyectoActual().horario.some((c) => c.grupo === '931' && c.materia === MET), 'materias del grupo · sin clases de Metodología en el 931 (fija incluida)')
    revisarSiempre(!proyectoActual().grupos.find((g) => g.id === '931')!.materias.includes(MET), 'materias del grupo · JSON sin Metodología en el 931')
    useInterfaz.getState().irA('horarios')
    html2 = render('sintético · horarios 931 sin Metodología')
    const centro = html2.slice(0, html2.lastIndexOf('<aside'))
    noDebeContener(centro, 'Metodología de la Investigación', 'materias del grupo · Metodología desaparece de Horarios del 931')

    // Agregar una optativa de 5.º: el formulario pone el 3.º (el suyo) primero y la marca "optativa".
    let idOpt = ''
    useProyecto.getState().actualizar((p: Proyecto) => {
      const r = matG.agregarMateria(p, { nombre: 'Computación Cuántica', semestre: 5, hc: 2, hl: 0, ht: 0, requiereComputo: false, requiereProyector: true, optativa: true })
      idOpt = r.id
      return r.proyecto
    })
    useInterfaz.getState().irA('grupos')
    panelG({ agregandoMateria: '931' })
    html2 = panelDe(render('sintético · agregar materias al 931'))
    debeContener(html2, 'Agregar materias al <!-- -->931', 'materias del grupo · formulario en el panel')
    debeContener(html2, '(el suyo)', 'materias del grupo · su semestre marcado')
    debeTenerAyuda(html2, 'Se agregan sin profesor y con subgrupos', 'materias del grupo · ayuda del formulario')
    debeContener(html2, 'Computación Cuántica<span class="text-xs text-muted-foreground">optativa</span>', 'materias del grupo · optativa marcada en el formulario')
    revisarSiempre(html2.indexOf('Metodología de la Investigación') >= 0 && html2.indexOf('Metodología de la Investigación') < html2.indexOf('Computación Cuántica'), 'materias del grupo · su semestre va primero')
    agregarMateriasDesdePanel('931', [idOpt])
    html2 = render('sintético · grupos 931 con la optativa')
    noDebeContener(panelDe(html2), 'Agregar materias al', 'materias del grupo · panel cerrado al agregar')
    debeContener(html2, '>optativa</span>', 'materias del grupo · etiqueta optativa en la tabla')
    debeContener(html2, '>de 5.º</span>', 'materias del grupo · etiqueta de otro semestre en la tabla')
    debeContener(html2, 'Sin profesor.', 'materias del grupo · la optativa entra sin profesor')
    revisarSiempre(
      proyectoActual().asignaciones.some((a) => a.grupo === '931' && a.materia === idOpt && a.profesor === null),
      'materias del grupo · asignación de la optativa en el JSON',
    )

    // Crear un grupo desmarcando Metodología.
    const htmlForm = aislado(createElement(FormularioGrupo, { proyecto: proyectoActual(), deshabilitado: false, onCrear: () => {}, onCancelar: () => {} }))
    debeContener(htmlForm, 'aria-label="Materias del grupo nuevo"', 'materias del grupo · lista en el formulario de grupo nuevo')
    debeContener(htmlForm, 'checked=""/>Metodología de la Investigación', 'materias del grupo · Metodología marcada al crear')
    const del3 = proyectoActual().materias.filter((m) => m.semestre === 3 && !m.optativa).map((m) => m.id)
    crearGrupoDesdePanel({ semestre: 3, turno: 'matutino', alumnos: 25, materias: del3.filter((m) => m !== MET) })
    const creado = useInterfaz.getState().grupoEditado
    revisarSiempre(creado === '931-2' && !proyectoActual().grupos.find((g) => g.id === creado)!.materias.includes(MET), 'materias del grupo · 931-2 sin Metodología')
    revisarSiempre(!proyectoActual().asignaciones.some((a) => a.grupo === creado && a.materia === MET), 'materias del grupo · 931-2 sin asignaciones de Metodología')
    debeContener(render('sintético · grupos 931-2 creado sin Metodología'), 'No lleva: <!-- -->Metodología de la Investigación', 'materias del grupo · aviso en el grupo creado')

    // Con la corrida: botones desactivados y el formulario del panel en un fieldset desactivado.
    panelG({ agregandoMateria: '931-2' })
    useInterfaz.getState().setCorrida({ estado: 'corriendo' })
    html2 = render('sintético · materias del grupo con la corrida')
    for (const boton of ['Agregar materia al grupo', 'Quitar del grupo']) {
      revisarSiempre(new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2), `materias del grupo · ${boton} desactivado con la corrida`)
      revisarSiempre(!new RegExp(`<button(?![^>]*disabled="")[^>]*>(?:(?!</button>).)*${boton}</button>`).test(html2), `materias del grupo · ningún ${boton} activo con la corrida`)
    }
    debeContener(panelDe(html2), '<fieldset disabled=""', 'materias del grupo · formulario del panel desactivado con la corrida')
    useInterfaz.getState().setCorrida({ estado: 'inactiva' })
  }

  // Nombre del profesor en las tarjetas, Configuración → Preferencias y modo oscuro.
  {
    const prof = await servidor.ssrLoadModule('/src/lib/profesores.ts')
    const pref = await servidor.ssrLoadModule('/src/lib/preferencias.ts')
    const col = await servidor.ssrLoadModule('/src/lib/colocar.ts')
    const { acomodarEn, marcarParaColocar } = await servidor.ssrLoadModule('/src/pantallas/Acomodo.tsx')
    archivo.cargarEjemplo('sintetico')
    useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
    // La tarjeta muestra solo el nombre; el title, "P03 · Nombre".
    const c = proyectoActual().horario.find((x) => x.profesor === 'P03' && !x.fija)!
    useProyecto.getState().actualizar((p: Proyecto) => prof.cambiarNombreProfesor(p, 'P03', 'Ana López'))
    useInterfaz.getState().irA('horarios')
    for (const [tipo, id, antes] of [['grupo', c.grupo, c.salon], ['salon', c.salon, c.grupo]] as const) {
      useInterfaz.getState().verVista(tipo, id)
      const h = render(`sintético · tarjeta de P03 con nombre en la vista por ${tipo} ${id}`)
      debeContener(h, `<!-- --> · <!-- -->${antes} · Ana López`, `tarjetas · solo el nombre en la vista por ${tipo}`)
      noDebeContener(h, `<!-- --> · <!-- -->${antes} · P03`, `tarjetas · sin el id en la tarjeta (vista por ${tipo})`)
      debeContener(h, `${antes} · P03 · Ana López`, `tarjetas · el id con el nombre en el title (vista por ${tipo})`)
    }

    // Preferencias: no marcan "(modificado)" y no cambian al cargar.
    archivo.cargarEjemplo('sintetico')
    useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
    useInterfaz.getState().setProyectoAlAbrir(proyectoActual())
    useInterfaz.getState().irA('configuracion')
    usePreferencias.getState().setTema('oscuro')
    usePreferencias.getState().setFijarAMano(false)
    html2 = render('configuración con tema oscuro y sin fijar a mano')
    // La nota de Preferencias menciona "(modificado)": se revisa solo la barra superior.
    noDebeContener(html2.slice(0, html2.indexOf('</header>')), '(modificado)', 'preferencias · no marcan "(modificado)" en la barra')
    debeContener(html2, 'dark:text-white">CRONO</span>', 'tema oscuro · el nombre del logo sigue al tema')
    debeContener(html2, 'role="switch" aria-checked="false"', 'preferencias · interruptor apagado')
    debeContener(html2, pref.ADVERTENCIA_SIN_FIJAR, 'preferencias · advertencia al apagar fijar a mano')
    const radios = html2.match(/<input[^>]*name="tema"[^>]*>/g) ?? []
    revisarSiempre(radios.length === 3 && radios.filter((r) => r.includes('checked=""')).every((r) => r.includes('value="oscuro"')) && radios.some((r) => r.includes('checked=""')), 'preferencias · tema oscuro marcado')
    archivo.cargarEjemplo('publicado')
    revisarSiempre(usePreferencias.getState().tema === 'oscuro' && usePreferencias.getState().fijarAMano === false, 'preferencias · Cargar ejemplo no las cambia')
    archivo.cargarEjemplo('sintetico')

    // Con fijar a mano apagado: nota en Horarios y lo colocado queda no fijo.
    useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario.filter((x: { id: string }) => x.id !== c.id) }))
    useInterfaz.getState().irA('horarios')
    useInterfaz.getState().verVista('grupo', c.grupo)
    html2 = render('horarios con fijar a mano apagado')
    debeContener(html2, 'Lo que acomodas a mano no queda fijo', 'preferencias · nota en Horarios')
    debeContener(html2, pref.ADVERTENCIA_SIN_FIJAR, 'preferencias · advertencia en Horarios')
    debeTenerAyuda(html2, 'Queda no fijo, con su profesor', 'preferencias · ayuda de por asignar')
    const porColocar = col.bloquesPorAsignar(proyectoActual()).find((b: { grupo: string }) => b.grupo === c.grupo)!
    marcarParaColocar({ tipo: 'bloque', clave: porColocar.clave })
    acomodarEn('lun', 7)
    const colocada = proyectoActual().horario.find((x) => x.id === useInterfaz.getState().claseSeleccionada)
    revisarSiempre(!!colocada && colocada.fija === false, 'preferencias · colocar con fijar a mano apagado deja la clase no fija')
    usePreferencias.getState().setFijarAMano(true)
    noDebeContener(render('horarios con fijar a mano activado'), 'Lo que acomodas a mano no queda fijo', 'preferencias · sin nota con fijar a mano activado')

    // El script de index.html pone .dark antes de pintar (con localStorage y matchMedia simulados), y aplicarTema también.
    const indice = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
    const script = indice.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''
    const conTema = (guardado: string | null, sistemaOscuro: boolean) => {
      const clases = new Set<string>()
      const documento = { documentElement: { classList: { add: (x: string) => clases.add(x) } } }
      new Function('localStorage', 'matchMedia', 'document', script)({ getItem: () => guardado }, () => ({ matches: sistemaOscuro }), documento)
      return clases.has('dark')
    }
    revisarSiempre(conTema(JSON.stringify({ tema: 'oscuro' }), false), 'tema oscuro · el script de index.html pone .dark')
    revisarSiempre(conTema(JSON.stringify({ tema: 'sistema' }), true), 'tema del sistema oscuro · el script pone .dark')
    revisarSiempre(!conTema(JSON.stringify({ tema: 'sistema' }), false), 'tema del sistema claro · el script no pone .dark')
    revisarSiempre(!conTema(null, true), 'sin preferencia · claro aunque el sistema esté en oscuro')
    revisarSiempre(!conTema('{roto', true), 'preferencia inválida · el script no falla y queda claro')
    const clasesHtml = new Set<string>()
    pref.aplicarTema({ classList: { toggle: (x: string, f: boolean) => (f ? clasesHtml.add(x) : clasesHtml.delete(x), f) } }, pref.esOscuro('oscuro', false))
    revisarSiempre(clasesHtml.has('dark'), 'tema oscuro · aplicarTema pone .dark al html')
    usePreferencias.getState().setTema('claro')
    debeContener(render('tema claro'), 'text-[#0D1E3E] dark:text-white">CRONO</span>', 'tema claro · nombre del logo en azul marino')
  }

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
  debeTenerAyuda(html2, 'Fijar es el modo corrección: al volver a ejecutar, lo no fijo se acomoda desde cero', 'horarios · ayuda del modo corrección')
  debeTenerAyuda(panelDe(html2), 'Fíjala para que se quede en este día, hora y salón.', 'detalles · ayuda de Fijar')
  debeTenerAyuda(panelDe(html2), 'También puedes arrastrarla a otra casilla', 'detalles · ayuda de Mover')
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
  const htmlAvisoDetalles = aislado(
    createElement(FijarClaseVista, { fija: false, aviso: fij.avisoAlDesfijar(proyectoActual(), virtual), deshabilitado: false, onCambiar: () => {} }),
  )
  debeContener(
    htmlAvisoDetalles,
    'Al volver a ejecutar, el algoritmo la pondrá en un salón físico dentro del horario y dejará de ser en línea. Mientras no ejecutes, la evaluación la marca fuera de horario.',
    'detalles · aviso tras desfijar la virtual',
  )
  noDebeContener(
    aislado(createElement(FijarClaseVista, { fija: true, aviso: null, deshabilitado: false, onCambiar: () => {} })),
    'Al volver a ejecutar, el algoritmo',
    'detalles · sin aviso en una fija',
  )

  // El aviso de una sola vez de "Desfijar todas".
  const htmlEnLinea = aislado(createElement(AvisoDesfijadas, { clases: ['931 · Metodología de la Investigación T'], onCerrar: () => {} }))
  debeContener(htmlEnLinea, 'Al volver a ejecutar, 931 · Metodología de la Investigación T dejará de ser en línea', 'horarios · aviso tras desfijar todas')
  debeContener(htmlEnLinea, 'Entendido', 'horarios · aviso con Entendido')
  if (aislado(createElement(AvisoDesfijadas, { clases: [], onCerrar: () => {} })) === '') console.log('ok     horarios · sin clases en línea, sin aviso')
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
    if (botonDesactivado(html2, boton)) console.log(`ok     horarios · ${boton} desactivado con la corrida`)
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
  const htmlEditor = aislado(createElement(DatosProyectoEditor, { inicial: { carrera: 'ISyTE', periodo: '2026-2' }, onGuardar: () => {}, onCancelar: () => {} }))
  debeContener(htmlEditor, 'aria-label="Carrera"', 'barra · editor con Carrera')
  debeContener(htmlEditor, 'value="2026-2"', 'barra · editor con el periodo')
  debeContener(
    aislado(createElement(DatosProyectoEditor, { inicial: { carrera: ' ', periodo: '2026-2' }, onGuardar: () => {}, onCancelar: () => {} })),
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
  for (const pantalla of ['horarios', 'evaluacion', 'ejecutar', 'profesores', 'grupos', 'salones', 'mapa', 'restricciones'] as const) {
    useInterfaz.getState().irA(pantalla)
    html2 = render(`en blanco · ${pantalla}`)
    if (pantalla === 'restricciones') debeContener(html2, 'Hora universitaria', 'en blanco · trae las horas universitarias')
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

  // Plantilla ISyTE: materias y salones del sintético, y las horas universitarias más Actividades ISyTE
  // (jueves de 10 a 11), todas para todos: un grupo nuevo queda bloqueado el jueves de 10 a 11.
  archivo.cargar(dpr.proyectoNuevo(archivo.ejemplo('sintetico'), datosNuevos, 'plantilla'), 'nuevo')
  const sint = archivo.ejemplo('sintetico')
  if (proyectoActual().materias.length === sint.materias.length && proyectoActual().salones.length === sint.salones.length && proyectoActual().grupos.length === 0)
    console.log('ok     plantilla · materias y salones del sintético, sin grupos')
  else (fallas++, console.log('FALLA  plantilla · contenido inesperado'))
  useProyecto.getState().actualizar((p: Proyecto) => grp.crearGrupo(p, { semestre: 3, turno: 'matutino', alumnos: 25 }).proyecto)
  revisarSiempre(
    proyectoActual().restricciones.map((r: { nombre: string; desde: number; aplicaA: { tipo: string } }) => `${r.nombre} ${r.desde} ${r.aplicaA.tipo}`).join(' | ') ===
      'Hora universitaria 11 todos | Hora universitaria 16 todos | Actividades ISyTE 10 todos',
    'plantilla · horas universitarias y Actividades ISyTE, para todos',
  )
  const { armarVista } = await servidor.ssrLoadModule('/src/lib/vista.ts')
  const sombras931 = armarVista(proyectoActual(), 'grupo', '931', new Set()).sombras
  revisarSiempre(
    sombras931.some((x: { dia: string; hora: number; titulo: string }) => x.dia === 'jue' && x.hora === 10 && x.titulo === 'Actividades ISyTE'),
    'plantilla · Horarios del 931 sombrea el jueves de 10 a 11 (Actividades ISyTE)',
  )
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', '931')
  debeContener(render('plantilla · horarios del 931'), 'title="Actividades ISyTE"', 'plantilla · sombra de Actividades ISyTE en la cuadrícula')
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

  // <Ayuda> suelto: botón (no envía formularios), aria-label con el texto e ícono.
  {
    const { Ayuda } = await servidor.ssrLoadModule('/src/componentes/Ayuda.tsx')
    const h = aislado(createElement(Ayuda, { texto: 'Texto de "prueba" & más' }))
    debeContener(h, 'type="button"', 'ayuda · botón')
    debeContener(h, 'aria-label="Ayuda: Texto de &quot;prueba&quot; &amp; más"', 'ayuda · aria-label')
    debeContener(h, 'lucide-info', 'ayuda · ícono Info')
    debeTenerAyuda(h, 'Texto de "prueba" & más', 'ayuda · el texto no está visible con el tooltip cerrado')
  }

  // El formulario, con y sin cambios sin guardar.
  const htmlNuevo = aislado(
    createElement(FormularioNuevoProyecto, { inicial: datosNuevos, sinGuardar: true, onGuardar: () => {}, onCrear: () => {}, onCancelar: () => {} }),
  )
  for (const texto of ['Plantilla ISyTE', 'En blanco', 'Hay cambios sin guardar', 'Guardar antes', 'Crear proyecto', 'value="2027-1"'])
    debeContener(htmlNuevo, texto, 'nuevo proyecto · formulario')
  debeTenerAyuda(htmlNuevo, 'Configuración, materias, salones y restricciones del ejemplo', 'nuevo proyecto · ayuda de Plantilla ISyTE')
  debeTenerAyuda(htmlNuevo, 'Solo la configuración (días y horas)', 'nuevo proyecto · ayuda de En blanco')
  noDebeContener(
    aislado(createElement(FormularioNuevoProyecto, { inicial: datosNuevos, sinGuardar: false, onGuardar: () => {}, onCrear: () => {}, onCancelar: () => {} })),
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
    aislado(createElement(ConfirmarLimpiarHorario, { resumen: resumenLimpio, onConfirmar: () => {}, onCancelar: () => {} })),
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
    if (botonDesactivado(html2, boton)) console.log(`ok     ${boton} desactivado con la corrida`)
    else (fallas++, console.log(`FALLA  ${boton} activo con la corrida`))
  }
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Mapa curricular: agregar, editar y quitar materias desde el panel derecho.
  const mat = await servidor.ssrLoadModule('/src/lib/materias.ts')
  const pm = await servidor.ssrLoadModule('/src/lib/panel-mapa.ts')
  const { FormularioMateria, ConfirmarCambioMapa, AvisoCambiosSinGuardar, accionPanelMapa, pedirEnPanelMapa } = await servidor.ssrLoadModule('/src/pantallas/MapaCurricular.tsx')
  const revisar = (ok: boolean, nombre: string) => (ok ? console.log(`ok     ${nombre}`) : (fallas++, console.log(`FALLA  ${nombre}`)))
  /** Escribe en el formulario del panel (como si el usuario cambiara los campos). */
  const escribir = (cambio: Record<string, unknown>) =>
    accionPanelMapa((p: { borrador: object }, proy: Proyecto) => ({ panel: pm.cambiarBorrador(p, { ...p.borrador, ...cambio }), proyecto: proy }))
  const nombreDe = (id: string) => proyectoActual().materias.find((m) => m.id === id)?.nombre
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  useInterfaz.getState().irA('mapa')
  html2 = render('sintético · mapa curricular')
  debeContener(html2, 'HC 1 · HL 0 · HT 2', 'mapa · horas de la tarjeta')
  debeContener(html2, 'Grupos: 931, 932', 'mapa · grupos del semestre')
  debeContener(html2, 'En 931, 932', 'mapa · grupos de la tarjeta')
  debeContener(html2, 'aria-label="Laboratorio en sala de cómputo"', 'mapa · marca de cómputo')
  debeContener(html2, 'aria-label="Agregar materia en 8.º semestre"', 'mapa · agregar en una columna')
  noDebeContener(html2, 'aria-label="Editar ', 'mapa · las tarjetas ya no tienen lápiz')
  noDebeContener(html2, 'aria-label="Quitar Lenguaje C"', 'mapa · las tarjetas ya no tienen basura')
  noDebeContener(html2, 'Mover a', 'mapa · las tarjetas ya no tienen el select Mover a')
  debeContener(panelDe(html2), 'Haz clic en una tarjeta para editarla, o agrega una materia.', 'mapa · panel sin nada abierto')

  // Formulario con sus props (agregar con el id generado; editar con el id fijo y hasta 9.º).
  const datosMateria = { nombre: 'Computación Cuántica', semestre: 3, hc: 2, hl: 2, ht: 0, requiereComputo: true, requiereProyector: true }
  const existentes = proyectoActual().materias.map((m) => m.id)
  const sinAccion = { intento: false, onCambiar: () => {}, onGuardar: () => {}, onQuitar: () => {}, onCancelar: () => {} }
  debeContener(
    aislado(createElement(FormularioMateria, { borrador: pm.borradorDe(datosMateria), existentes, ...sinAccion })),
    'computacion-cuantica',
    'mapa · formulario con el id generado',
  )
  const primera = proyectoActual().materias[0]
  const htmlEditar = aislado(createElement(FormularioMateria, { borrador: pm.borradorDe(primera), id: primera.id, existentes, ...sinAccion }))
  debeContener(htmlEditar, '(no cambia)', 'mapa · editar con el id fijo')
  debeContener(htmlEditar, '9.º semestre', 'mapa · semestres hasta 9')

  // "Agregar materia" de una columna abre en el panel el formulario vacío con ese semestre.
  pedirEnPanelMapa({ tipo: 'agregar', semestre: 8 })
  html2 = panelDe(render('sintético · mapa con Agregar materia en el panel'))
  debeContener(html2, 'aria-label="Agregar materia"', 'mapa · formulario de agregar en el panel')
  debeContener(html2, 'selected="">8.º semestre', 'mapa · el formulario vacío trae el semestre de la columna')
  debeContener(html2, '(se genera del nombre)', 'mapa · id generado en el panel')

  // Agregar desde el panel: la confirmación sale debajo del formulario; al confirmar, la materia queda abierta.
  escribir({ ...pm.borradorDe(datosMateria) })
  accionPanelMapa(pm.guardar)
  html2 = panelDe(render('sintético · mapa con la confirmación de agregar'))
  debeContener(html2, '¿Agregar Computación Cuántica?', 'mapa · confirmación de agregar en el panel')
  debeContener(html2, 'Se agrega a 931 y 932 sin profesor (4 asignaciones).', 'mapa · efecto de agregar')
  revisar(html2.indexOf('aria-label="Agregar materia"') < html2.indexOf('¿Agregar Computación Cuántica?'), 'mapa · la confirmación va debajo del formulario')
  accionPanelMapa(pm.confirmar)
  html2 = render('sintético · mapa con materia nueva')
  debeContener(html2, 'Computación Cuántica', 'mapa · tarjeta nueva')
  debeContener(html2, '(modificado)', 'mapa · barra modificada')
  debeContener(html2, 'cambió: las materias', 'mapa · título de la marca')
  revisar(/<article[^>]*aria-pressed="true"[^>]*aria-label="Computación Cuántica"/.test(html2), 'mapa · la tarjeta nueva queda resaltada')
  debeContener(panelDe(html2), '(no cambia)', 'mapa · la materia nueva queda abierta para editar')
  debeContener(panelDe(html2), 'Quitar materia', 'mapa · botón Quitar materia en el panel')
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('932')
  html2 = render('sintético · grupos 932 con la materia nueva')
  debeContener(html2, 'Computación Cuántica', 'grupos · materia nueva en 932')
  debeContener(html2, 'Sin profesor.', 'grupos · materia nueva sin profesor')
  if (proyectoActual().asignaciones.filter((a) => a.materia === 'computacion-cuantica').length === 4) console.log('ok     guardar · 4 asignaciones de la materia nueva')
  else (fallas++, console.log('FALLA  guardar · asignaciones de la materia nueva'))

  // Renombrar desde el panel: no cambia ningún grupo, así que se guarda sin confirmar y conserva el id.
  useInterfaz.getState().irA('mapa')
  escribir({ nombre: 'Cómputo Cuántico' })
  accionPanelMapa(pm.guardar)
  debeContener(render('sintético · mapa con materia renombrada'), 'Cómputo Cuántico', 'mapa · materia renombrada')
  revisar(nombreDe('computacion-cuantica') === 'Cómputo Cuántico', 'mapa · renombrar conserva el id')

  // Aviso de cambios sin guardar al hacer clic en otra tarjeta: Cancelar, Descartar y Guardar.
  escribir({ nombre: 'Cambio sin guardar' })
  pedirEnPanelMapa({ tipo: 'editar', id: 'lenguaje-c' })
  html2 = panelDe(render('sintético · mapa con el aviso de cambios sin guardar'))
  debeContener(html2, 'Hay cambios sin guardar en <!-- -->Cómputo Cuántico<!-- -->.', 'mapa · aviso de cambios sin guardar')
  for (const boton of ['Guardar', 'Descartar', 'Cancelar']) debeContener(html2, `>${boton}</button>`, `mapa · aviso con ${boton}`)
  debeContener(
    aislado(createElement(AvisoCambiosSinGuardar, { nombre: 'X', onGuardar: () => {}, onDescartar: () => {}, onCancelar: () => {} })),
    'Guárdalos o descártalos antes de abrir otra materia.',
    'mapa · texto del aviso',
  )
  accionPanelMapa((p: object, proy: Proyecto) => ({ panel: pm.cancelarAviso(p), proyecto: proy }))
  html2 = panelDe(render('sintético · mapa tras cancelar el aviso'))
  noDebeContener(html2, 'Hay cambios sin guardar', 'mapa · Cancelar quita el aviso')
  debeContener(html2, 'value="Cambio sin guardar"', 'mapa · Cancelar conserva lo escrito')
  pedirEnPanelMapa({ tipo: 'editar', id: 'lenguaje-c' })
  accionPanelMapa(pm.descartar)
  html2 = render('sintético · mapa tras descartar')
  debeContener(panelDe(html2), `value="${nombreDe('lenguaje-c')}"`, 'mapa · Descartar abre la otra tarjeta')
  revisar(nombreDe('computacion-cuantica') === 'Cómputo Cuántico', 'mapa · Descartar no guarda')
  pedirEnPanelMapa({ tipo: 'editar', id: 'computacion-cuantica' })
  escribir({ nombre: 'Cómputo Cuántico II' })
  pedirEnPanelMapa({ tipo: 'editar', id: 'lenguaje-c' })
  accionPanelMapa(pm.guardarYSeguir)
  html2 = render('sintético · mapa tras guardar desde el aviso')
  revisar(nombreDe('computacion-cuantica') === 'Cómputo Cuántico II', 'mapa · Guardar del aviso guarda')
  debeContener(panelDe(html2), `value="${nombreDe('lenguaje-c')}"`, 'mapa · Guardar del aviso abre la otra tarjeta')
  debeContener(html2, '(modificado)', 'mapa · barra modificada tras guardar desde el aviso')

  // Quitar desde el panel: la confirmación va debajo del formulario, con las fijas entre paréntesis.
  pedirEnPanelMapa({ tipo: 'editar', id: 'metodologia-investigacion' })
  accionPanelMapa(pm.pedirQuitar)
  html2 = panelDe(render('sintético · mapa con la confirmación de quitar'))
  debeContener(html2, 'Quitar Metodología de la Investigación', 'mapa · confirmación de quitar en el panel')
  revisar(/Se quita de 931: 2 asignaciones y \d+ clases \(1 fija\)\./.test(html2), 'mapa · efecto de quitar con "(1 fija)"')
  accionPanelMapa(pm.confirmar)
  if (!JSON.stringify(proyectoActual()).includes('metodologia-investigacion')) console.log('ok     guardar · el JSON ya no nombra la materia quitada')
  else (fallas++, console.log('FALLA  guardar · el JSON todavía nombra la materia quitada'))
  html2 = render('sintético · mapa sin metodología')
  noDebeContener(html2, 'Metodología de la Investigación', 'mapa · materia quitada')
  debeContener(panelDe(html2), 'Haz clic en una tarjeta', 'mapa · el panel se cierra al quitar')

  // Con la corrida: el formulario del panel, Agregar materia y las tarjetas se desactivan.
  pedirEnPanelMapa({ tipo: 'editar', id: 'lenguaje-c' })
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · mapa con la corrida')
  if (/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Agregar materia<\/button>/.test(html2)) console.log('ok     mapa · Agregar materia desactivado con la corrida')
  else (fallas++, console.log('FALLA  mapa · Agregar materia activo con la corrida'))
  const panelCorrida = panelDe(html2)
  revisar(/<fieldset disabled=""[^>]*>(?:(?!<\/fieldset>).)*Quitar materia/.test(panelCorrida), 'mapa · Quitar materia desactivado con la corrida (fieldset)')
  debeContener(panelCorrida, 'El algoritmo está corriendo; la edición se reactiva al terminar.', 'mapa · nota del panel con la corrida')
  revisar(/<article[^>]*aria-disabled="true"[^>]*aria-label="Lenguaje C"/.test(html2), 'mapa · tarjetas sin elegir con la corrida')
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Mapa curricular: mover materias (con el selector de semestre del panel) y semestres (con las flechas).
  const escaparRe = (t: string) => t.replace(/[()]/g, (x) => `\\${x}`)
  const botonActivo = (html: string, etiqueta: string) => new RegExp(`<button(?![^>]*disabled="")[^>]*aria-label="${escaparRe(etiqueta)}"`).test(html)
  const botonInactivo = (html: string, etiqueta: string) =>
    new RegExp(`<button[^>]*disabled=""[^>]*aria-label="${escaparRe(etiqueta)}"|<button[^>]*aria-label="${escaparRe(etiqueta)}"[^>]*disabled=""`).test(html)
  archivo.cargarEjemplo('sintetico')
  useProyecto.getState().actualizar((p: Proyecto) => ({ ...p, horario: resultado.horario }))
  useInterfaz.getState().irA('mapa')
  html2 = render('sintético · mapa con controles de mover')
  revisar(botonActivo(html2, 'Mover columna a la izquierda (4.º semestre)'), 'mapa · mover columna a la izquierda activo')
  revisar(botonInactivo(html2, 'Mover columna a la izquierda (3.º semestre)'), 'mapa · la primera columna no va más a la izquierda')
  revisar(botonInactivo(html2, 'Quitar 3.º semestre'), 'mapa · no se quita un semestre con grupos')
  debeContener(html2, 'draggable="true"', 'mapa · tarjetas y columnas arrastrables')
  revisar(/<button(?![^>]*disabled="")[^>]*>(?:(?!<\/button>).)*Agregar semestre<\/button>/.test(html2), 'mapa · Agregar semestre activo hasta 9')
  // Agregar el 9.º (vacío, en la sesión): se puede quitar y ya no se puede agregar otro.
  useInterfaz.getState().setSemestresVacios([9])
  html2 = render('sintético · mapa con el 9.º vacío')
  debeContener(html2, 'aria-label="9.º semestre"', 'mapa · columna 9.º')
  revisar(botonActivo(html2, 'Quitar 9.º semestre'), 'mapa · el 9.º vacío se puede quitar')
  revisar(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Agregar semestre<\/button>/.test(html2), 'mapa · Agregar semestre desactivado en 9')
  noDebeContener(html2, '(modificado)', 'mapa · un semestre vacío no cambia el proyecto')
  // Mover una materia del 6.º al 7.º con el selector de semestre del panel: sale de 961 y entra a 972.
  const deSexto = proyectoActual().materias.find((m) => m.semestre === 6 && !m.optativa)!
  pedirEnPanelMapa({ tipo: 'editar', id: deSexto.id })
  html2 = panelDe(render('sintético · mapa con una materia del 6.º abierta'))
  revisar(/<select[^>]*aria-label="Semestre de la materia"/.test(html2), 'mapa · selector de semestre en el panel')
  debeContener(html2, 'selected="">6.º semestre', 'mapa · el selector muestra el semestre actual')
  debeContener(html2, '7.º semestre', 'mapa · el selector ofrece el 7.º')
  escribir({ semestre: 7 })
  accionPanelMapa(pm.guardar)
  html2 = panelDe(render('sintético · mapa con la confirmación de mover'))
  debeContener(html2, `¿Mover ${deSexto.nombre} a 7.º semestre?`, 'mapa · confirmación de mover en el panel')
  debeContener(html2, 'Se agrega a 972 sin profesor', 'mapa · mover entra a 972')
  debeContener(html2, 'Se quita de 961', 'mapa · mover sale de 961')
  accionPanelMapa(pm.confirmar)
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('972')
  debeContener(render('sintético · grupos 972 con la materia movida'), deSexto.nombre, 'grupos · la materia movida entra a 972')
  // Soltar una tarjeta en otra columna (arrastre): la confirmación de mover sale en el panel.
  const deCuarto = proyectoActual().materias.find((m) => m.semestre === 4 && !m.optativa)!
  useInterfaz.getState().irA('mapa')
  pedirEnPanelMapa({ tipo: 'mover', id: deCuarto.id, semestre: 5 })
  debeContener(panelDe(render('sintético · mapa tras soltar una tarjeta')), `¿Mover ${deCuarto.nombre} a 5.º semestre?`, 'mapa · arrastre con la confirmación en el panel')
  accionPanelMapa((p: object, proy: Proyecto) => ({ panel: pm.cancelarConfirmacion(p), proyecto: proy }))
  escribir({ semestre: 4 })
  // Reordenar: la columna 3.º a la derecha intercambia 3.º y 4.º; 931 recibe las de 4.º.
  const columnas = mat.semestresDelMapa(proyectoActual(), [9])
  const reorden = mat.reordenarColumnas(proyectoActual(), columnas, 0, 1)
  const htmlReorden = aislado(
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
  useInterfaz.getState().irA('grupos')
  useInterfaz.getState().verGrupo('931')
  html2 = render('sintético · grupos 931 tras reordenar')
  debeContener(html2, cuarto.nombre, 'grupos · 931 recibe las materias del 4.º')
  debeContener(html2, '(modificado)', 'mapa · barra modificada tras reordenar')
  revisar(proyectoActual().grupos.find((g) => g.id === '931')!.semestre === 3, 'grupos · 931 conserva su semestre')
  // Quitar el 9.º vacío.
  useInterfaz.getState().setSemestresVacios([])
  useInterfaz.getState().irA('mapa')
  noDebeContener(render('sintético · mapa sin el 9.º'), 'aria-label="9.º semestre"', 'mapa · 9.º quitado')
  // Con la corrida, nada se mueve y el selector de semestre del panel queda desactivado.
  pedirEnPanelMapa({ tipo: 'editar', id: deSexto.id })
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · mapa de mover con la corrida')
  revisar(botonInactivo(html2, 'Mover columna a la derecha (3.º semestre)'), 'mapa · flechas desactivadas con la corrida')
  revisar(/<fieldset disabled=""[^>]*>(?:(?!<\/fieldset>).)*aria-label="Semestre de la materia"/.test(panelDe(html2)), 'mapa · selector de semestre desactivado con la corrida')
  noDebeContener(html2, 'draggable="true"', 'mapa · nada se arrastra con la corrida')
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Salones: la capacidad por confirmar ya no se muestra (sigue en los datos).
  archivo.cargarEjemplo('sintetico')
  useInterfaz.getState().irA('salones')
  useInterfaz.getState().verSalon('E45-201')
  html2 = render('sintético · salones E45-201')
  debeContener(html2, 'Salón <!-- -->E45-201', 'salones · E45-201 seleccionado')
  noDebeContener(html2, '(por confirmar)', 'salones · sin marca de capacidad por confirmar')
  noDebeContener(html2, '40?', 'salones · la lista sin "?" en la capacidad')
  revisarSiempre(proyectoActual().salones.find((x) => x.id === 'E45-201')!.capacidadPorConfirmar === true, 'salones · capacidadPorConfirmar sigue en los datos')

  // Restricciones: lista, vista semanal con todas, editar por grupos, agregar, editar, quitar y solo lectura.
  const { abrirRestriccion, agregarRestriccionDesdePanel, guardarRestriccionDesdePanel, quitarRestriccionDesdePanel } =
    await servidor.ssrLoadModule('/src/pantallas/Restricciones.tsx')
  const lr = await servidor.ssrLoadModule('/src/lib/restricciones.ts')
  const sombraEn = (grupo: string, dia: string, h: number, titulo: string) =>
    armarVista(proyectoActual(), 'grupo', grupo, new Set()).sombras.some(
      (x: { dia: string; hora: number; titulo: string }) => x.dia === dia && x.hora === h && x.titulo === titulo,
    )
  const restriccion = (id: string) => proyectoActual().restricciones.find((r) => r.id === id)!
  const borrador = (id: string) => lr.borradorDe(restriccion(id), proyectoActual().grupos)
  archivo.cargarEjemplo('sintetico')
  useInterfaz.getState().irA('restricciones')
  html2 = render('sintético · restricciones')
  debeContener(html2, 'Grupos 931, 941, 961', 'restricciones · Actividades ISyTE matutino por grupos')
  debeContener(html2, 'Grupos 932, 952, 972, 982', 'restricciones · Actividades ISyTE vespertino por grupos')
  debeContener(html2, 'Todos los grupos', 'restricciones · hora universitaria para todos')
  debeContener(html2, 'La semana con todas las restricciones', 'restricciones · título de la vista semanal')
  debeContener(html2, 'Solo para algunos grupos', 'restricciones · leyenda del patrón claro')
  debeContener(
    html2,
    'title="Actividades ISyTE: grupos 931, 941, 961" data-sombra="restriccionAlgunos" data-casilla="jue-10"',
    'restricciones · jueves de 10 a 11 con el patrón claro y a quién aplica',
  )
  debeContener(html2, 'data-sombra="restriccion" data-casilla="jue-11"', 'restricciones · hora universitaria con el patrón normal')
  debeContener(html2, 'Actividades ISyTE: grupos 932, 952, 972, 982" data-sombra="restriccion" data-casilla="jue-16"', 'restricciones · en una casilla con las dos, manda la de todos')
  debeContener(panelDe(html2), 'Haz clic en una restricción para editarla, o agrega una.', 'restricciones · panel sin nada abierto')
  revisarSiempre(!sombraEn('932', 'jue', 10, 'Actividades ISyTE'), 'restricciones · el 932 no tiene Actividades ISyTE de 10 a 11 antes de editarla')

  // Abrir Actividades ISyTE matutina: el formulario con grupos elegidos y la casilla automática marcada.
  abrirRestriccion('actividades-isyte-matutino')
  html2 = panelDe(render('sintético · restricción por grupos en el panel'))
  debeContener(html2, 'aria-label="Editar restricción"', 'restricciones · la de grupos se edita con el formulario')
  debeContener(html2, 'Grupos elegidos', 'restricciones · opción Grupos elegidos')
  debeContener(html2, '931 · 3.º · matutino', 'restricciones · casillas de los grupos con semestre y turno')
  debeContener(html2, 'Matutinos', 'restricciones · atajo Matutinos')
  debeContener(html2, 'Agregar automáticamente los grupos nuevos de este turno (matutino)', 'restricciones · casilla automática por turno')
  revisarSiempre(borrador('actividades-isyte-matutino').automatico === true, 'restricciones · la casilla automática sale marcada (se deduce)')
  noDebeContener(html2, 'Aplicar a todos', 'restricciones · sin el botón Aplicar a todos')

  // Guardar sin tocar no escribe nada; guardarla como "Todos los grupos" la cambia al patrón normal.
  guardarRestriccionDesdePanel('actividades-isyte-matutino', borrador('actividades-isyte-matutino'))
  noDebeContener(render('sintético · guardar sin cambios'), '(modificado)', 'restricciones · guardar sin cambios no marca "(modificado)"')
  guardarRestriccionDesdePanel('actividades-isyte-matutino', { ...borrador('actividades-isyte-matutino'), alcance: 'todos' })
  html2 = render('sintético · restricción cambiada a todos')
  revisarSiempre(restriccion('actividades-isyte-matutino').aplicaA.tipo === 'todos', 'restricciones · "Todos los grupos" la cambia')
  debeContener(html2, 'title="Actividades ISyTE: todos los grupos" data-sombra="restriccion" data-casilla="jue-10"', 'restricciones · jueves de 10 a 11 con el patrón normal')
  debeContener(html2, '(modificado)', 'restricciones · barra modificada')
  debeContener(html2, 'cambió: las restricciones', 'restricciones · título de la marca')
  revisarSiempre(sombraEn('932', 'jue', 10, 'Actividades ISyTE'), 'restricciones · el 932 queda bloqueado el jueves de 10 a 11 en Horarios')
  revisarSiempre(!('turno' in JSON.parse(JSON.stringify(restriccion('actividades-isyte-matutino')))), 'guardar · el JSON sin turno en la de todos')

  // Agregar desde el panel con grupos elegidos (atajo Vespertinos); se ve en Horarios y en la validación previa.
  abrirRestriccion(null)
  html2 = panelDe(render('sintético · agregar restricción en el panel'))
  debeContener(html2, 'aria-label="Agregar restricción"', 'restricciones · formulario de agregar en el panel')
  debeContener(html2, 'Todos los grupos', 'restricciones · el formulario ofrece Todos los grupos')
  const vespertinos = lr.gruposDelAtajo(proyectoActual().grupos, 'vespertinos')
  agregarRestriccionDesdePanel(
    lr.datosDeBorrador(
      { ...lr.borradorVacio(proyectoActual().configuracion), nombre: 'Junta de academia', dias: ['vie'], desde: '12', hasta: '14', alcance: 'grupos', grupos: vespertinos, automatico: true },
      proyectoActual().configuracion,
      proyectoActual().grupos,
    ),
  )
  html2 = render('sintético · restricción agregada')
  debeContener(html2, 'Junta de academia', 'restricciones · la nueva en la lista')
  debeContener(panelDe(html2), 'value="Junta de academia"', 'restricciones · la nueva queda abierta')
  const junta = JSON.parse(JSON.stringify(proyectoActual())).restricciones.find((r: { id: string }) => r.id === 'junta-de-academia')
  revisarSiempre(
    junta?.aplicaA.tipo === 'grupos' && junta.aplicaA.ids.join() === '932,952,972,982' && junta.turno === 'vespertino',
    'guardar · el JSON lleva la nueva con los vespertinos y su turno',
  )
  revisarSiempre(sombraEn('982', 'vie', 12, 'Junta de academia') && !sombraEn('931', 'vie', 12, 'Junta de academia'), 'restricciones · la nueva se ve en Horarios del 982 y no del 931')
  debeContener(html2, 'title="Junta de academia: grupos 932, 952, 972, 982" data-sombra="restriccionAlgunos" data-casilla="vie-13"', 'restricciones · la nueva con el patrón claro')
  useInterfaz.getState().irA('ejecutar')
  debeContener(render('sintético · ejecutar con la restricción nueva'), 'Validación previa', 'restricciones · Ejecutar sigue validando')
  useInterfaz.getState().irA('restricciones')

  // Editar y quitar.
  guardarRestriccionDesdePanel('junta-de-academia', { ...borrador('junta-de-academia'), hasta: '15', tipo: 'preferente', automatico: false })
  revisarSiempre(
    restriccion('junta-de-academia').hasta === 15 && restriccion('junta-de-academia').tipo === 'preferente' && restriccion('junta-de-academia').turno === null,
    'restricciones · editar guarda horas, tipo y la casilla automática apagada (null)',
  )
  useInterfaz.getState().setPanelRestricciones({ abierta: { modo: 'editar', id: 'junta-de-academia' }, quitando: true })
  debeContener(panelDe(render('sintético · confirmación de quitar restricción')), '¿Quitar Junta de academia?', 'restricciones · confirmación de quitar en el panel')
  quitarRestriccionDesdePanel('junta-de-academia')
  html2 = render('sintético · restricción quitada')
  noDebeContener(html2, 'Junta de academia', 'restricciones · quitada')
  debeContener(panelDe(html2), 'Haz clic en una restricción', 'restricciones · panel cerrado al quitar')

  // Solo lectura: una por profesores que venga en el archivo.
  useProyecto.getState().actualizar((p: Proyecto) => ({
    ...p,
    restricciones: [...p.restricciones, { id: 'consejo', nombre: 'Consejo técnico', dias: ['lun'], desde: 7, hasta: 8, tipo: 'obligatoria', aplicaA: { tipo: 'profesores', ids: ['P03'] } }],
  }))
  abrirRestriccion('consejo')
  html2 = render('sintético · restricción de solo lectura')
  debeContener(html2, '(solo lectura)', 'restricciones · marca de solo lectura en la lista')
  debeContener(panelDe(html2), 'Viene del archivo; esta pantalla solo edita restricciones para todos los grupos o para grupos elegidos.', 'restricciones · nota de solo lectura')
  noDebeContener(panelDe(html2), 'aria-label="Editar restricción"', 'restricciones · la de profesores no se edita')

  // Con la corrida: Agregar y el formulario del panel desactivados.
  abrirRestriccion('hora-universitaria-1')
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  html2 = render('sintético · restricciones con la corrida')
  revisarSiempre(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Agregar restricción<\/button>/.test(html2), 'restricciones · Agregar desactivado con la corrida')
  debeContener(panelDe(html2), '<fieldset disabled=""', 'restricciones · formulario del panel desactivado con la corrida')
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })

  // Horarios: acomodar clases a mano en modo de clic (colocar, mover, regresar y cambiar salón).
  const acomodo = await servidor.ssrLoadModule('/src/pantallas/Acomodo.tsx')
  const col = await servidor.ssrLoadModule('/src/lib/colocar.ts')
  type Mov = { tipo: 'bloque'; clave: string } | { tipo: 'clase'; id: string }
  const primeraOk = (mov: Mov, salon?: string): [string, number] => {
    const estados: Map<string, string> = col.vistaPrevia(proyectoActual(), mov, [], salon)
    const clave = [...estados].find(([, e]) => e === 'ok')![0]
    const [dia, hora] = clave.split('-')
    return [dia, Number(hora)]
  }
  const porAsignar931 = () => col.delaVista(col.bloquesPorAsignar(proyectoActual()), { tipo: 'grupo', id: '931' }, false)
  const horasDe = (bs: { duracion: number }[]) => bs.reduce((s, b) => s + b.duracion, 0)
  archivo.cargarEjemplo('sintetico')
  useInterfaz.getState().irA('horarios')
  useInterfaz.getState().verVista('grupo', '931')
  const antes931 = porAsignar931()
  html2 = render('sintético · horarios con bloques por asignar')
  debeContener(panelDe(html2), `${antes931.length} bloques por asignar (${horasDe(antes931)} h)`, 'acomodo · conteo del 931 en el panel')
  debeContener(panelDe(html2), 'Ver todos', 'acomodo · interruptor Ver todos')
  debeTenerAyuda(panelDe(html2), 'Queda fijo, con su profesor y el mejor salón libre', 'acomodo · ayuda de por asignar')
  noDebeContener(panelDe(html2), 'Mientras corre el algoritmo no se acomodan clases.', 'acomodo · sin nota de la corrida si no corre')
  debeContener(panelDe(html2), 'aria-checked="false"', 'acomodo · Ver todos apagado')
  debeContener(html2, 'draggable="true"', 'acomodo · bloques arrastrables')
  noDebeContener(html2, 'data-estado=', 'acomodo · sin vista previa si no se coloca nada')
  useInterfaz.getState().setPorAsignarTodos(true)
  const todosLos = col.bloquesPorAsignar(proyectoActual())
  debeContener(panelDe(render('sintético · ver todos')), `${todosLos.length} bloques por asignar (${horasDe(todosLos)} h)`, 'acomodo · Ver todos cuenta todo el horario')
  useInterfaz.getState().setPorAsignarTodos(false)

  // Cajón del panel (debajo de xl): su fondo tapa la cuadrícula. Arrastrar un bloque desde por asignar lo
  // cierra, igual que colocar con clic, para poder soltarlo en la cuadrícula.
  const FONDO_CAJON = 'fixed inset-0 z-30'
  useInterfaz.getState().setPanelAbierto(true)
  debeContener(render('sintético · cajón del panel abierto'), FONDO_CAJON, 'cajón · fondo con el panel abierto')
  useInterfaz.getState().setArrastre({ tipo: 'bloque', clave: antes931[0].clave })
  revisarSiempre(!useInterfaz.getState().panelAbierto, 'cajón · arrastrar un bloque cierra el cajón')
  html2 = render('sintético · arrastrando un bloque')
  noDebeContener(html2, FONDO_CAJON, 'cajón · sin fondo mientras se arrastra')
  debeContener(html2, 'data-estado="ok"', 'cajón · vista previa en la cuadrícula al arrastrar')
  // En xl el panel no es cajón: sigue a la vista aunque panelAbierto sea falso.
  debeContener(html2, 'xl:visible xl:static', 'cajón · panel a la vista en xl')
  useInterfaz.getState().setArrastre(null)
  useInterfaz.getState().setPanelAbierto(true)
  useInterfaz.getState().setColocando({ tipo: 'bloque', clave: antes931[0].clave })
  revisarSiempre(!useInterfaz.getState().panelAbierto, 'cajón · colocar con clic lo sigue cerrando')
  useInterfaz.getState().setColocando(null)
  // Regresar una clase soltándola en el panel (xl): la zona sigue activa aunque el cajón se cierre.
  const deLa931 = proyectoActual().horario.find((x) => x.grupo === '931')!
  useInterfaz.getState().setArrastre({ tipo: 'clase', id: deLa931.id })
  html2 = render('sintético · arrastrando una clase hacia el panel')
  debeContener(panelDe(html2), 'Suelta aquí para regresarla a por asignar.', 'cajón · zona para regresar activa en el panel')
  debeContener(panelDe(html2), 'outline-dashed', 'cajón · zona para regresar marcada')
  noDebeContener(html2, FONDO_CAJON, 'cajón · sin fondo al arrastrar una clase')
  useInterfaz.getState().setArrastre(null)

  // Colocar: clic en el bloque y luego en una casilla verde.
  const bloque0 = antes931[0]
  acomodo.marcarParaColocar({ tipo: 'bloque', clave: bloque0.clave })
  html2 = render('sintético · colocando un bloque')
  debeContener(html2, 'Colocando ', 'acomodo · barra de lo que se coloca')
  debeContener(panelDe(html2), 'aria-pressed="true"', 'acomodo · el bloque queda marcado en el panel')
  debeContener(html2, 'data-estado="ok"', 'acomodo · casillas verdes')
  debeContener(html2, 'data-estado="choque"', 'acomodo · casillas rojas (hora universitaria)')
  revisarSiempre(html2.includes('data-casilla="jue-11" data-estado="choque"'), 'acomodo · el jueves de 11 a 12 en rojo')
  const [dia1, hora1] = primeraOk({ tipo: 'bloque', clave: bloque0.clave })
  acomodo.acomodarEn(dia1, hora1)
  const puesta = proyectoActual().horario.find((c) => c.grupo === '931' && c.materia === bloque0.materia && c.componente === bloque0.componente && c.fija && c.dia === dia1)
  revisarSiempre(!!puesta && puesta.hora === hora1 && puesta.profesor === bloque0.profesor, 'acomodo · la clase colocada es fija, con su profesor, en la casilla')
  revisarSiempre(useInterfaz.getState().claseSeleccionada === puesta?.id && useInterfaz.getState().colocando === null, 'acomodo · queda seleccionada y sale del modo de clic')
  html2 = render('sintético · clase colocada')
  debeContener(html2, '(modificado)', 'acomodo · barra modificada')
  debeContener(html2, 'cambió: las clases fijas', 'acomodo · título de la marca')
  debeContener(panelDe(html2), 'Quitar del horario', 'acomodo · Detalles con Quitar del horario')
  debeContener(panelDe(html2), 'aria-label="Salón de la clase"', 'acomodo · Detalles con el salón')
  revisarSiempre(JSON.parse(JSON.stringify(proyectoActual())).horario.some((c: { id: string; fija: boolean }) => c.id === puesta?.id && c.fija), 'guardar · el JSON lleva la clase colocada a mano')
  acomodo.acomodarEn('mar', 20)
  revisarSiempre(useInterfaz.getState().claseSeleccionada === null, 'acomodo · clic en una casilla sin nada por colocar quita la selección')
  const despues931 = porAsignar931()
  revisarSiempre(horasDe(despues931) === horasDe(antes931) - bloque0.duracion, 'acomodo · las horas colocadas salen de por asignar')
  debeContener(panelDe(render('sintético · panel después de colocar')), `${despues931.length} bloques por asignar`, 'acomodo · el panel cuenta lo que falta')

  // Mover con "Mover" de Detalles y luego clic en una casilla; en la vista por salón cambia el salón.
  const idPuesta = puesta!.id
  useInterfaz.getState().seleccionarClase(idPuesta)
  acomodo.marcarParaColocar({ tipo: 'clase', id: idPuesta })
  html2 = render('sintético · moviendo una clase')
  debeContener(html2, 'Moviendo ', 'acomodo · barra de lo que se mueve')
  debeContener(panelDe(html2), 'Haz clic en una casilla de la cuadrícula para moverla.', 'acomodo · Detalles en modo mover')
  const otraOk = [...col.vistaPrevia(proyectoActual(), { tipo: 'clase', id: idPuesta }, [])].find(
    ([k, e]: [string, string]) => e === 'ok' && k !== `${dia1}-${hora1}`,
  )![0] as string
  acomodo.acomodarEn(otraOk.split('-')[0], Number(otraOk.split('-')[1]))
  const claseMovida = proyectoActual().horario.find((c) => c.id === idPuesta)!
  revisarSiempre(`${claseMovida.dia}-${claseMovida.hora}` === otraOk && claseMovida.fija, 'acomodo · la clase movida queda en la casilla nueva, fija')
  useInterfaz.getState().verVista('salon', 'E45-301')
  acomodo.marcarParaColocar({ tipo: 'clase', id: idPuesta })
  const [dia3, hora3] = primeraOk({ tipo: 'clase', id: idPuesta }, 'E45-301')
  acomodo.acomodarEn(dia3, hora3)
  revisarSiempre(proyectoActual().horario.find((c) => c.id === idPuesta)!.salon === 'E45-301', 'acomodo · en la vista por salón, mover cambia el salón')
  acomodo.cambiarSalonDesdeDetalles(idPuesta, 'E45-201')
  revisarSiempre(proyectoActual().horario.find((c) => c.id === idPuesta)!.salon === 'E45-201', 'acomodo · cambiar el salón desde Detalles')
  useInterfaz.getState().verVista('grupo', '931')

  // Regresar con "Quitar del horario".
  acomodo.regresarAlPanel(idPuesta)
  revisarSiempre(!proyectoActual().horario.some((c) => c.id === idPuesta), 'acomodo · Quitar del horario la quita')
  revisarSiempre(useInterfaz.getState().claseSeleccionada === null, 'acomodo · sin selección después de regresarla')
  debeContener(panelDe(render('sintético · clase regresada')), `${antes931.length} bloques por asignar (${horasDe(antes931)} h)`, 'acomodo · vuelve a por asignar')

  // Con la corrida: nada se coloca ni se arrastra.
  useInterfaz.getState().setCorrida({ estado: 'corriendo' })
  acomodo.marcarParaColocar({ tipo: 'bloque', clave: bloque0.clave })
  revisarSiempre(useInterfaz.getState().colocando === null, 'acomodo · con la corrida no entra al modo de clic')
  html2 = render('sintético · acomodo con la corrida')
  debeContener(panelDe(html2), 'Mientras corre el algoritmo no se acomodan clases.', 'acomodo · nota con la corrida')
  noDebeContener(html2, 'draggable="true"', 'acomodo · nada se arrastra con la corrida')
  revisarSiempre(/<button[^>]*disabled=""[^>]*data-bloque=/.test(panelDe(html2)), 'acomodo · bloques del panel desactivados con la corrida')
  useInterfaz.getState().seleccionarClase(proyectoActual().horario[0].id)
  html2 = panelDe(render('sintético · Detalles con la corrida'))
  revisarSiempre(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Quitar del horario<\/button>/.test(html2), 'acomodo · Quitar del horario desactivado con la corrida')
  revisarSiempre(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Mover<\/button>/.test(html2), 'acomodo · Mover desactivado con la corrida')
  useInterfaz.getState().setCorrida({ estado: 'inactiva' })
  useInterfaz.getState().seleccionarClase(null)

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
