# Contexto del proyecto CRONO

## 1. Problema

En ISyTE el horario se arma a mano cada semestre en hojas de cálculo. El proceso actual (según entrevistas con la coordinación, noviembre de 2026):

1. Al final del semestre la coordinación inicia la planeación.
2. Los profesores proponen materias; la coordinación asigna y la academia valida quién imparte cada una.
3. Se envía por correo un formato de disponibilidad en hoja de cálculo, con fecha límite.
4. La dirección comparte la lista de salones con capacidad; los salones se reparten entre programas mediante una bitácora, con prioridad para quien tiene acordado el salón.
5. La coordinación acomoda grupos, materias, profesores y salones verificando capacidad y equipo.
6. Se publican horarios por grupo, profesor y salón en Word.
7. Si un profesor rechaza su horario o se da de baja, se reacomoda a mano.

Dificultades reportadas: grupos numerosos contra capacidad de salones, disponibilidad de profesores que trabajan fuera, rechazos de horario que provocan reacomodos en cadena. En horarios de muestra hay bloques de 3 horas seguidas, contrarios a la preferencia de 1 a 2 horas.

Es una instancia del University Course Timetabling Problem (UCTP), NP-completo (Even, Itai y Shamir, 1976).

## 2. Instancia 2026-2

Grupos (3er a 8vo semestre; 1ro y 2do quedan fuera):

| Grupo | Semestre | Alumnos proyectados |
|---|---|---|
| 931 | 3 | 25 |
| 932 | 3 | 25 |
| 941 | 4 | 36 |
| 952 | 5 | 38 |
| 961 | 6 | 26 |
| 972 | 7 | 38 |
| 982 | 8 | 26 |

Salones permitidos: solo los que aparecen en el horario real de ISyTE, con las capacidades de la lista oficial de la facultad (detalle en la sección 8). La tabla original de la coordinación también listaba E45-Telemática, E40-Sala C, E45-ISyTE y la Sala D; ninguno se usa en el horario real con ese nombre.

Las materias son las del horario real de 2026-2 (`datos/horarios-reales.csv`), no las del mapa curricular, porque no coinciden. `docs/mapa-curricular.md` queda solo como referencia. Cada materia tiene horas de clase (HC), laboratorio (HL) y taller (HT) por semana. Cada componente se programa por separado, en uno o más bloques, y puede tener profesor distinto.

## 3. Reglas

Duras (si se violan, el horario no es válido):
- Horario de 7:00 a 21:00 (transporte urbano). Días y horas configurables. Excepción: una clase fija en salón virtual (ver sección 4).
- Restricciones obligatorias:
  - Hora universitaria: jueves de 11 a 12 y de 16 a 17, para todos.
  - Actividades ISyTE (Hora ISyTE): jueves de 10 a 11, para todos los grupos (corregido en diciembre de 2026).
    - Antes se suponía una matutina de 10 a 11 y una vespertina de 16 a 17, por turno. La vespertina fue un supuesto equivocado.
    - `datos/sintetico.json` y `datos/isyte-2026-2.json` conservan esas dos restricciones por grupos para reproducir los resultados del reporte; no se cambian.
    - Los proyectos nuevos ya usan la correcta (ver Nuevo proyecto en la sección 6).
- Todas las horas HC, HL y HT de cada materia se cubren en la semana: las duraciones de los bloques del componente suman sus horas, con cualquier número de bloques. Si el componente está en subgrupos, se programan los dos subgrupos.
- Un profesor, un grupo o un salón no tienen dos sesiones a la misma hora (con las excepciones de subgrupos y salón virtual de la sección 4). Los subgrupos son mitades fijas del grupo: la A puede estar en clase mientras la B está en otra, pero el mismo profesor no puede dar dos bloques a la vez (tampoco la A y la B de su laboratorio), y dos bloques en el mismo salón siempre chocan.
- El profesor solo da clase en su disponibilidad y no pasa de su `maxHorasDia` (horas distintas del día).
- Capacidad del salón mayor o igual a los alumnos del bloque: el grupo completo, o la mitad redondeada hacia arriba si es un subgrupo.
- El salón tiene el equipo requerido: computadoras solo para el componente HL de las materias con `requiereComputo`; proyector para todos los componentes de las materias con `requiereProyector`. HC y HT pueden ir en salas de cómputo si caben (se penaliza como blanda).
- No usar horas ocupadas por otros programas en salones compartidos.
- Las reglas de profesor (choques, disponibilidad, `maxHorasDia`, "prefiere no") no se aplican a las clases con `profesor: null`. Así se puede evaluar `datos/horario-real.json`, que no tiene profesores.

Partición de las horas de un componente en bloques (`particiones` en el modelo). La partición puede variar entre las opciones permitidas; la primera es la preferida (`particion`):

| Horas | Preferida | Alternativa |
|---|---|---|
| 1 | 1 | — |
| 2 | 2 | 1 + 1 |
| 3 | 2 + 1 | 1 + 1 + 1 |
| 4 | 2 + 2 | 2 + 1 + 1 |
| 5 | 2 + 2 + 1 | 2 + 3 |

Con más de 5 horas solo hay una opción: bloques de 2 y uno de 1 si sobra. Hoy ningún componente pasa de 4 h.

- El número de bloques de un componente puede cambiar: el modelo solo exige que las duraciones sumen las horas. Una partición fuera de la tabla no es violación dura; la miden `fragmentacion` y `bloqueLargo`.
- La primera versión del algoritmo usa la partición preferida. Los movimientos de partir y unir bloques se agregan después a la mutación y a la búsqueda local.

Blandas (se penalizan; pesos por defecto, ajustables en la interfaz):
- Bloque largo: 50 por cada hora que pase de 2 en una racha de horas seguidas de la misma materia (3 h = 50, 4 h = 100). Dos bloques seguidos de la misma materia forman una racha.
- Hueco: 10 por cada hora vacía. Se mide por grupo y día y por perfil de alumno (ver abajo): horas sin clase entre la primera y la última. Un hueco que solo tiene una mitad del grupo cuenta. No cuentan las horas bloqueadas por una restricción obligatoria que aplica al grupo (a todos, por semestre o por grupo), como la hora universitaria o Actividades ISyTE; las restricciones de profesor o de salón y las preferentes sí cuentan como hueco. En el horario real, los 10 huecos que se medían antes caían todos en esas horas del jueves.
- Fuera de turno: 10 por cada hora de clase del grupo fuera de la franja de su turno (`FRANJAS_TURNO`: matutino de 7 a 14, vespertino de 14 a 21), por perfil de alumno.
- Misma materia el mismo día: 5 por cada hora que pase de 2 horas de una materia en el día, por grupo, sumando todos sus componentes. Ejemplos: C de 1 h + T de 1 h no se penaliza; C de 2 h + L de 2 h cobra 2 horas (10).
- Cambio de salón entre clases seguidas del grupo: 2 por cada par de bloques seguidos con salón distinto, por perfil de alumno.
- Hora marcada por el profesor como "prefiere no": 5.
- Restricción preferente ocupada (hora ISyTE como comodín): 5.
- Laboratorio antes que la clase en la semana: 3.
- Cambio de edificio entre clases seguidas: por definir (0 lo desactiva).
- HC o HT en sala de cómputo: 1 por cada hora del bloque en un salón con computadoras. Está permitido, pero ocupa una sala que hace falta para los laboratorios.
- Fragmentación: 3 por cada bloque de más respecto a la partición preferida, por componente y subgrupo. Ejemplo: 4 h en 2 + 1 + 1 cuesta 3.
- Horario parejo: 3 por cada hora de diferencia entre la entrada más temprana y la más tardía del grupo en la semana, y lo mismo para la salida. La entrada y la salida de cada día salen de los bloques de cada perfil de alumno; los días sin clase del perfil no cuentan, y se toma el perfil con más diferencia en la semana. Ejemplo: entradas a las 7, 8 y 10, y salidas a las 12, 13 y 13 cuestan 3 × (3 + 1) = 12.

Perfiles de alumno y bloques virtuales (diciembre de 2026, con los subgrupos fijos de la sección 4):
- En un grupo con subgrupos hay dos perfiles de alumno: el A (bloques del grupo completo + bloques del subgrupo A, de cualquier materia) y el B (grupo completo + subgrupo B). La A y la B no comparten alumnos.
- Hueco, fuera de turno, bloque largo, misma materia el mismo día y cambio de salón se calculan en los dos perfiles y se toma el peor por grupo y día. Horario parejo es semanal: se toma el perfil con más diferencia. Sin subgrupos, los dos perfiles son el grupo completo y el resultado es el de siempre.
  - Así no se cuenta doble una hora en que la A y la B están en clases distintas: la A de 14 a 16 y la B de 16 a 18 en un grupo matutino son 2 h fuera de turno, no 4.
  - Y un hueco que solo tiene una mitad sí cuenta: clase de 7 a 9, laboratorio A de 11 a 13 y laboratorio B de 9 a 11 dan 2 h de hueco para la A, aunque el grupo en conjunto no tenga horas vacías.
  - Bloque largo y misma materia: cada materia se mide en los dos perfiles; por grupo y día se suman las materias de cada perfil y se toma el peor. Ejemplo: C de 2 h + L A de 1 h + L B de 1 h cobra 1 hora (5), no 2. Un laboratorio A seguido del B no forma racha.
  - Cambio de salón: un par de bloques seguidos cuenta en un perfil si los dos son del grupo completo o de su subgrupo. Una clase del grupo seguida de los dos subgrupos en otras salas cuenta un cambio; un bloque A seguido de uno B no cuenta.
  - El detalle de cada violación dice qué perfil fue el peor ("931 · A · lun: 2 h de hueco"), y solo se listan las violaciones de ese perfil, para que sumen lo mismo que el desglose.
- Laboratorio antes que la clase no se pasó a perfiles: sigue contando aparte la A y la B de cada materia y suma las dos (si los laboratorios A y B van los dos antes de la clase, cuesta 6). Es semanal y por materia, no por grupo y día, así que "el peor por grupo y día" no le aplica directamente.
- Antes (hasta el 1 de diciembre de 2026) hueco, fuera de turno y horario parejo se medían sobre la unión de todos los bloques del grupo, y bloque largo, misma materia y cambio de salón sumaban el perfil A y el B.
- Los bloques en salón virtual no participan en huecos, fuera de turno, cambio de salón ni horario parejo. La clase virtual del 931 no cuesta nada por esas reglas. Sí cuentan en misma materia el mismo día.

## 4. Modelo de datos (forma del JSON)

Definido en `src/modelo/index.ts` (fuente de verdad; si este resumen y el código difieren, manda el código).

```
Proyecto {
  configuracion: { dias: Dia[], horaInicio: number, horaFin: number, periodo, carrera,
                   pesos: Pesos, formatoExportacion: "xlsx" | "csv", algoritmo: ParametrosAlgoritmo }
  materias:      { id, nombre, semestre, hc, hl, ht, requiereComputo, requiereProyector, optativa? }[]
  grupos:        { id, semestre, alumnos, turno: "libre" | "matutino" | "vespertino", salonPreferido?,
                   materias: IdMateria[] }[]
  asignaciones:  { grupo, materia, componente: "HC" | "HL" | "HT", profesor | null, subgrupos?: 1 | 2 }[]
  profesores:    { id, nombre?, maxHorasDia?, ocupado: Casilla[], prefiereNo: Casilla[], materias?: IdMateria[] }[]
  salones:       { id, edificio, tipo: "aula" | "computo" | "proyectos", capacidad, capacidadPorConfirmar?, computadoras: boolean,
                   proyector: boolean, ocupado: Casilla[], virtual? }[]
  restricciones: { id, nombre, dias, desde, hasta, tipo: "obligatoria" | "preferente",
                   aplicaA: { tipo: "todos" | "semestres" | "grupos" | "profesores" | "salones", ids? }, turno? }[]
  horario:       { id, grupo, materia, componente, subgrupo?: 1 | 2, profesor, salon, dia, hora, duracion, fija: boolean }[]
}
Casilla = [Dia, hora]   // casillas de 1 hora
Dia = "lun" | "mar" | "mie" | "jue" | "vie" | "sab"
Pesos = { bloqueLargo, hueco, prefiereNo, restriccionPreferente, laboratorioAntesDeClase, cambioEdificio,
          fueraDeTurno, mismaMateriaMismoDia, cambioSalon, salaComputoSinLaboratorio, fragmentacion,
          horarioParejo }
ParametrosAlgoritmo = { tipo: "memetico" | "genetico", poblacion, generaciones, cruza, mutacion,
                        busquedaLocal, pasosBusquedaLocal, paroSinMejora, semilla: number | null,
                        respetarFijas: boolean }
```

Decisiones tomadas (noviembre de 2026):
- Horas en formato de 24 h. `horaFin` y `restricciones.hasta` son exclusivas: con 21 la última clase termina a las 21:00.
- `aplicaA` con `tipo: "todos"` no lleva `ids`; en los demás tipos `ids` es obligatorio (números para semestres, ids de texto para lo demás).
- En `horario`, `profesor` puede ser `null` (igual que en `asignaciones`); `salon` es obligatorio. `hora` es la hora de inicio y `duracion` está en horas.
- Pesos, formato de exportación y parámetros del algoritmo viven dentro de `configuracion`, para que se guarden en el JSON del proyecto.
- Valores por defecto (`PESOS_POR_DEFECTO`, `ALGORITMO_POR_DEFECTO` y `proyectoVacio()` en `src/modelo/index.ts`):
  - Pesos: bloqueLargo 50, hueco 10, prefiereNo 5, restriccionPreferente 5, laboratorioAntesDeClase 3, cambioEdificio 0 (por definir; 0 lo desactiva), fueraDeTurno 10, mismaMateriaMismoDia 5, cambioSalon 2, salaComputoSinLaboratorio 1, fragmentacion 3, horarioParejo 3.
  - Algoritmo: memético, población 80, 40 generaciones, cruza 0.8, mutación 0.5, búsqueda local en todos los hijos (1.0) con 200 pasos de LS1, paro tras 15 generaciones sin mejora, semilla aleatoria (`null`), respetar fijas. Las 40 generaciones salen de medir: con 300, una corrida del sintético tardaba unos 6 minutos (ver sección 5).
  - Configuración: lunes a viernes, 7 a 21, periodo 2026-2, ISyTE, exportación xlsx.
- `tipo: "genetico"` es el AG puro (sin búsqueda local) para el experimento AG contra memético. La semilla fija permite repetir corridas en los experimentos.
- **Cómputo:** `requiereComputo` aplica solo al componente HL. En las materias reales vale `hl > 0`: 31 de 45. HC y HT nunca piden computadoras, pero pueden ir en una sala de cómputo donde quepan; cada hora así se penaliza con `salaComputoSinLaboratorio`.
- **Subgrupos:** cualquier asignación puede tener `subgrupos: 2` (subgrupos A y B, guardados como 1 y 2), aunque casi siempre es un HL.
  - Cada subgrupo es un bloque aparte, con la mitad de los alumnos redondeada hacia arriba (`alumnosPorBloque`), y en `horario` se marca con `subgrupo: 1 | 2`.
  - Los dos subgrupos siempre se programan.
  - **Subgrupos fijos** (supuesto adoptado en diciembre de 2026): el grupo se divide en dos mitades fijas. Mientras el Grupo 1 toma el laboratorio de una materia, el Grupo 2 toma el de otra, con otro profesor y en otro salón; así aparece en horarios publicados de otras carreras de FIAD. Por lo tanto, el subgrupo A son los mismos alumnos en todas las materias del grupo, y lo mismo el B.
    - Es un **supuesto respaldado por horarios publicados de otras carreras de FIAD, pendiente de confirmar con la coordinación de ISyTE** (sección 9). Reemplaza a la regla conservadora que se usaba antes (solo la A y la B del mismo componente podían coincidir), que no tenía respaldo en ningún horario.
  - Reglas de choque para la aptitud:
    - **`choqueGrupo`:** un bloque del grupo completo choca con cualquier otro bloque del grupo. Un bloque de la A choca con otros bloques de la A y con los del grupo completo, pero nunca con bloques de la B (de la misma materia o de otra). Igual para la B.
      - Por hora, las horas de choque son los bloques del grupo menos el mayor conjunto que puede convivir (un bloque del grupo completo, o una A y una B), es decir, el mínimo de bloques que habría que quitar para que no quede choque. Ejemplos: A de Programación con B de Bases de Datos, 0; A de las dos materias, 1; una clase del grupo con una A y una B, 1 (basta quitar la clase); dos A y dos B, 2.
      - La aplican la aptitud (`choquesGrupo`, con la ocupación por grupo completo, A y B) y la estimación de choques del algoritmo (`costoDuro`: un bloque completo cuenta todo lo del grupo; uno de la A, lo del grupo completo y la A). Construcción, operadores y las dos búsquedas locales pasan por `costoDuro`; ninguno tiene la regla escrita aparte.
    - **`choqueProfesor` y `choqueSalon` no cambian:** cuentan siempre que sea el mismo profesor o el mismo salón, también entre la A y la B del mismo laboratorio. Como una asignación tiene un solo profesor, su A y su B van a horas distintas; la A de una materia y la B de otra, con profesores distintos, sí pueden coincidir.
      - Antes la aptitud dejaba al profesor dar la A y la B a la vez. El memético lo aprovechaba: por ejemplo, 972 Aplicaciones Móviles L A y B con P02, jueves de 19 a 21, en E40-DIBB y E45-LR. Se corrigió el 1 de diciembre de 2026 (prueba en `scripts/aptitud-datos.test.ts`).
  - **Regla automática** (`subgruposNecesarios`): si el grupo completo no cabe en ningún salón permitido (no virtual) que cumpla los requisitos del componente (`salonCumple`), ese componente se divide en 2. Si ni la mitad cabe, la instancia no tiene solución por capacidad.
  - En la instancia (`isyte-2026-2.json` y `sintetico.json`), un componente va en subgrupos solo si lo exige la regla automática (capacidad), no porque el horario publicado lo marque (ver la interpretación del horario publicado en la sección 8).
- **Salón virtual:** un salón con `virtual: true` representa una clase en línea. Reglas para la aptitud:
  - No tiene límite de capacidad (se ignora `capacidad`) y no genera choques de salón.
  - Los choques de grupo y de profesor sí cuentan.
  - Una clase `fija` en salón virtual no cuenta como fuera de horario aunque pase de `horaInicio`–`horaFin`. Tampoco se revisa la disponibilidad del profesor en las horas fuera de ese rango, porque `ocupado` solo cubre las horas configuradas.
  - Sus bloques no participan en huecos, fuera de turno ni cambio de salón.
  - El algoritmo no coloca clases nuevas en salones virtuales: solo se usan para clases fijas.
  - Tiene `proyector: true` para cumplir el requisito de las materias (en línea se comparte la pantalla).
- **Turnos:** salen de la clave del grupo (`turnoPorClave`): tercer dígito 1 = matutino, 2 = vespertino. 931, 941 y 961 son matutinos; 932, 952, 972 y 982 son vespertinos. El turno es blando: cada hora fuera de la franja (`FRANJAS_TURNO`) se penaliza con `fueraDeTurno`.
- **Claves de grupo** (diciembre de 2026): 9 (ISyTE) + semestre (3 a 8) + turno (1 o 2). El primer grupo de ese semestre y turno no lleva sufijo (931); los siguientes llevan -2, -3… (931-2), y se usa la primera clave libre de esa serie. `turnoPorClave` lee el tercer carácter, así que sirve igual con sufijo; en la interfaz el turno de un grupo es de solo lectura. Se revisó que nada suponga claves de exactamente 3 caracteres: los ids de gen del algoritmo (`grupo-materia-componente-…`) siguen siendo únicos, el importador solo acepta los grupos de la instancia, la interfaz no exporta todavía y las listas usan el orden del arreglo, que `crearGrupo` mantiene con `compararGrupos` (números como números: 931 < 931-2 < 931-10 < 932).
- **`Restriccion.turno?: Turno | null`** (diciembre de 2026, solo de la interfaz; el algoritmo lo ignora): si una restricción por grupos recibe los grupos nuevos de un turno. Lo decide la casilla "Agregar automáticamente los grupos nuevos de este turno" de Restricciones. Tres estados (`turnoDeRestriccion`):
  - Sin campo: se deduce del turno común de sus grupos, como antes (las dos de Actividades ISyTE del sintético, que no lo traen, siguen recibiendo los grupos nuevos de su turno). Se llena la primera vez que hace falta (al crear o quitar un grupo) y se conserva aunque la lista quede vacía; una lista vacía sin campo no recibe grupos nuevos.
  - Un turno: un grupo nuevo de ese turno entra solo (`crearGrupo`).
  - `null`: no recibe grupos nuevos y no se deduce. Quitar un grupo lo saca de la lista y conserva el `null`.
  - "(modificado)" distingue sin campo de `null`.
- **Listas vacías en `aplicaA`** (diciembre de 2026): al quitar un profesor, salón o grupo, su id sale de las restricciones que lo nombran y la restricción se conserva aunque la lista quede vacía. Una lista vacía no aplica a nadie: ni en la aptitud (`indice.ts` solo marca los ids presentes) ni en la validación previa (hay pruebas).
- **Materias por grupo:** en un proyecto nuevo, `grupo.materias` se precarga de las materias del semestre (`materiasDelSemestre`, que excluye optativas). Se puede editar para agregar optativas (`optativa: true`; su `semestre` es el sugerido) o materias de otros semestres. Las asignaciones salen de `grupo.materias`, no del semestre. En la instancia 2026-2, `grupo.materias` sale del horario real de cada grupo (por ejemplo, 932 no lleva Metodología de la Investigación).
  - Desde diciembre de 2026 la lista se edita en Grupos y asignaciones (quitar y agregar materias por grupo; al crear un grupo se pueden desmarcar materias de su semestre). Ver la sección 6.
  - El Mapa curricular no regresa sola una materia de su semestre que se quitó a mano de un grupo: editar sus horas, su nombre o sus requisitos no la toca, porque `aplicarMaterias` solo recorre `grupo.materias`. Solo entra si deja de estar por semestre y vuelve a estarlo (moverla de semestre y de regreso, o de optativa a obligatoria).
- **Nombre del profesor** (`Profesor.nombre`, diciembre de 2026): opcional y editable en Profesores. El id (P05) sigue siendo la clave en asignaciones, clases y restricciones, y no cambia; el nombre solo se muestra junto a él ("P05 · Ana", `nombreProfesor` en `src/lib/profesores.ts`), o solo "P05" si no tiene. Se guarda sin espacios en los extremos; vacío borra el campo (`cambiarNombreProfesor`). Ni `datos/` ni el algoritmo lo usan, así que la regla de identificar a los profesores por código se mantiene en los datos y el código; los nombres solo existen en los JSON del usuario.
  - Los mensajes de la validación y de la aptitud se arman en `src/algoritmo/` solo con el id. La interfaz los muestra con `conNombresDeProfesor`, que cambia cada id completo de un profesor con nombre por "P05 · Ana" (P1 no toca P10).
- **Materias que puede impartir** (`Profesor.materias`, diciembre de 2026): ausente = puede impartir cualquier materia (así siguen funcionando los archivos de antes; ninguno de `datos/` lo trae); un arreglo, aunque esté vacío, = solo esas. Un arreglo vacío no se borra ni equivale a "cualquiera".
  - El algoritmo no lo usa: no elige profesores, que vienen fijos en `asignaciones`.
  - `revisarAsignaciones` (`src/lib/asignaciones.ts`) da un error `profesorNoImparte` por cada asignación con un profesor que no puede impartir su materia ("931 · Base de Datos C: P03 no puede impartir Base de Datos."). Lo suman la validación previa de Ejecutar (bloquea Correr) y `npm run correr` (solo lo imprime); `npm run experimentos` no.
- Estado: store de Zustand `useProyecto` en `src/store/proyecto.ts` (`cargarProyecto`, `actualizar`, `nuevoProyecto`).
- Stack instalado: Vite 8, React 19, TypeScript 7, Tailwind v4, shadcn/ui (estilo new-york, base radix, alias `@/` → `src/`).

## 5. Algoritmo memético

Base de inspiración (citar en el artículo qué se tomó de cada uno):
- Jat y Yang (2008), algoritmo memético para el UCTP: artículo base. Lo que se tomó y lo que se adaptó está al final de la descripción del algoritmo (pendiente de revisar contra el PDF).
- Lewis (2008); Burke y Petrovic (2002): restricciones duras y blandas, evaluación por penalización.
- Müller, Rudová y Barták (2005): reprogramación con perturbación mínima (clases fijas, modo reparar).
- De Werra (1985): colocar primero lo más restringido.

Algoritmo (implementado en `src/algoritmo/`, diciembre de 2026):
- Archivos:
  - `azar.ts`: generador mulberry32 con semilla (`crearAzar`). Todo el azar del algoritmo pasa por él. Con `semilla: null` se sortea una semilla con `Math.random` y el resultado la reporta para poder repetir la corrida.
  - `representacion.ts`: genes, individuos, conversión a `Clase[]` y tablas de ocupación para estimar choques.
  - `construccion.ts`: población inicial heurística.
  - `operadores.ts`: torneo, cruza por grupo y los vecindarios N1, N2 y N3, con deshacer.
  - `busqueda-local.ts`: LS1 y LS2.
  - `memetico.ts`: `crearCorrida(proyecto, opciones)` (una generación por `paso()`, con `cancelar()` y `resultado()`) y `ejecutar(proyecto, { alProgreso, cancelado })`, el ciclo síncrono para Node y las pruebas.
- Representación: cada gen es un bloque de una asignación (grupo, materia, componente, subgrupo y profesor ya decididos) con duración fija. El individuo guarda el día, la hora de inicio y el salón de cada gen. Los bloques salen de la partición preferida (`particion`) de las horas que faltan después de las clases fijas. En el sintético son 140 genes móviles y 1 fijo.
  - Las clases fijas también son genes, pero inmóviles: ningún operador las toca. Con `respetarFijas: false` se ignoran y sus horas se programan como las demás. Las clases no fijas que ya trae el proyecto también se ignoran (el modo reparar queda pendiente).
  - **Decisión de diseño: dominio filtrado.** Cada gen solo puede tomar días activos, horas de inicio donde el bloque cabe en el horario y salones no virtuales que cumplen capacidad y equipo (`salonCumple`).
    - Por construcción, el algoritmo nunca viola fuera de horario, capacidad, computadoras ni proyector, ni deja horas sin cubrir.
    - La búsqueda se concentra en choques, disponibilidad y reglas blandas.
    - Si ningún salón cumple, el dominio son todos los salones físicos y la aptitud marca la violación.
- Aptitud: siempre la de `evaluar()`, jerárquica (duras y luego blandas).
  - El individuo se escribe sobre un mismo arreglo de `Clase` que se reutiliza, así que el caché de ids por posición de la aptitud sirve en cada evaluación.
  - Las estimaciones de `representacion.ts` (`costoDuro`, `costoBlando`) solo guían dónde colocar o qué mover. Nunca deciden si se acepta un cambio.
- Población inicial (De Werra, 1985):
  - Orden: primero los genes con menos lugares válidos, es decir, día y hora sin bloqueo del grupo ni del profesor, por el número de salones de su dominio. En empate van los más largos y luego los de grupos más grandes. El orden lleva 30% de ruido para que cada individuo sea distinto.
  - Colocación: cada gen revisa todo su dominio con la ocupación de lo ya colocado, se queda con los lugares de menor costo duro estimado y elige al azar entre los 3 de menor costo blando estimado.
  - Con `tipo: "memetico"`, cada individuo inicial pasa por la búsqueda local.
- Generación: los 2 mejores pasan sin cambios (elitismo) y el resto se llena con hijos. Para cada hijo:
  1. Torneo de 2 para cada padre.
  2. Cruza por grupo con probabilidad `cruza`; si no hay cruza, el hijo es una copia del primer padre.
  3. Mutación con probabilidad `mutacion`: un movimiento al azar de N1, N2 o N3.
  4. Búsqueda local con probabilidad `busquedaLocal`.
- Vecindarios: N1 mueve un bloque a otro día, hora o salón de su dominio. N2 intercambia día y hora de dos bloques; cada uno conserva su salón. N3 rota día y hora entre tres bloques. Un movimiento que saca un bloque del horario se rechaza.
- LS1 (hasta `pasosBusquedaLocal` movimientos evaluados, 200 por defecto):
  - Fase dura: recorre en orden aleatorio los bloques con choque estimado y prueba N1, luego N2 y luego N3. Acepta el primer movimiento que baje las duras y se repite mientras haya mejora.
  - Fase blanda: recorre todos los bloques y acepta el primer movimiento que mejore sin subir las duras. Con 0 duras, eso significa bajar las blandas sin crear duras.
  - Muestreo de N1: recorre todo el dominio del bloque (unas 650 posiciones, revisadas con la ocupación, sin evaluar) y prueba los 8 lugares de menor costo estimado que no empeoran sus choques ("mover a lugares libres").
  - Muestreo de N2 y N3: prueban 4 compañeros cada uno, la mitad de las veces del mismo grupo, porque así se arreglan los choques de grupo.
- LS2:
  1. Toma al azar el 20% de las casillas de día y hora.
  2. Elige la más penalizada: choques estimados × 1000 más las blandas estimadas de sus bloques.
  3. Mueve cada bloque de esa casilla al mejor de 5 lugares al azar.
  4. Conserva los cambios solo si en conjunto mejoran.
- Paro: al llegar a `generaciones`, tras `paroSinMejora` generaciones sin mejorar al mejor (en duras o en blandas), al pasar el límite de tiempo o de evaluaciones (`limiteMs` y `limiteEvaluaciones` en las opciones de la corrida; se revisan al terminar cada generación) o al cancelar.
- Resultado: el horario del mejor con las fijas, su aptitud con detalle, el historial por generación (mejor y promedio de duras y blandas, evaluaciones y milisegundos), la semilla, las evaluaciones y el motivo de paro.
- Validación de factibilidad previa (`factibilidad.ts`, `validarFactibilidad(proyecto)`): condiciones necesarias, no suficientes, para que exista un horario sin duras. Devuelve errores (en la pantalla Ejecutar bloquean) y avisos, con un mensaje legible. `npm run correr` y `npm run experimentos` la imprimen antes de correr. Ejecutar y `npm run correr` le suman `revisarAsignaciones` (materias que puede impartir cada profesor, sección 4), que vive fuera de `src/algoritmo/`.
  - **Horas que ocupa un grupo**: las del grupo completo más el máximo entre las de la A y las de la B (subgrupos fijos: la A y la B pueden estar a la vez en clases distintas). Si un mismo profesor da la A y la B de un laboratorio, esas horas no pueden coincidir, así que también cuenta el máximo de lo que cada profesor da a la A y la B juntas: horas = completo + máx(A, B, A + B de un mismo profesor). Las horas ya cubiertas por clases fijas no cuentan, por subgrupo.
  - **Horas de un profesor**: cada subgrupo por separado (un L de 2 h dividido son 4 h).
  - **Disponibilidad por grupo** (`revisarDisponibilidadGrupos`): para cada subconjunto S de los profesores de un grupo, las horas que ocupan en el grupo los bloques de S (completo_S + máx(A_S, B_S, A + B de cada profesor de S)) deben caber en las casillas en que al menos uno de ellos está libre y el grupo no está bloqueado (condición de Hall). Revisar solo el total no basta: cinco vespertinos pueden no alcanzar aunque un sexto esté libre en la mañana.
    - Casillas por día: las libres de alguno de los profesores de S (sin `ocupado` ni restricciones obligatorias del profesor o del grupo), sin pasar de la suma de sus `maxHorasDia`.
    - Las asignaciones sin profesor cuentan como un profesor libre en todo el horario del grupo.
    - Error si en algún subconjunto las horas no caben; aviso si caben con menos de 20% de margen (`MARGEN_DISPONIBILIDAD`). El mensaje nombra el subconjunto más justo. Ejemplo (el sintético antes de corregirlo; entonces se contaban las horas por alumno): "952: 36 h por alumno con todos sus profesores (P02, P04, P09, P15, P17 y P18), que juntos solo tienen 34 casillas libres para el grupo. Faltan 2 h: habrá choques sin importar el algoritmo."
    - Con hasta 14 profesores por grupo se revisan todos los subconjuntos (en ISyTE son de 4 a 10); con más, solo los individuales y el total.
  - **Disponibilidad por profesor** (`revisarDisponibilidadProfesores`): las horas del profesor en todos sus grupos deben caber en sus casillas libres (horario permitido, sin `ocupado` ni restricciones obligatorias para todos o para él), sin pasar de `maxHorasDia` por día. Error si no caben; aviso con menos de 20% de margen.
  - Cada asignación tiene al menos un salón físico que cumple capacidad y equipo (error).
  - Componentes sin profesor (aviso).
- Worker: la corrida avanza por pasos para que el Worker ceda el turno entre generaciones y pueda atender el mensaje de cancelar. Una cancelación conserva el mejor encontrado.
- Tiempo (sintético, población 80, en Node):
  - Cada evaluación cuesta de 65 a 80 µs y cada hijo hace unos 230 movimientos evaluados, así que cada generación tarda cerca de 1.2 s.
  - Con 300 generaciones, una corrida tardaba unos 6 minutos. Por eso el valor por defecto bajó a 40 generaciones, con paro tras 15 sin mejora: cerca de 1 minuto.
  - La evaluación por diferencias queda como mejora pendiente, por si hace falta más velocidad.
- `npm run correr -- <proyecto.json> [--semilla N] [--tipo memetico|genetico] [--generaciones N] [--poblacion N] [--paro N] [--pasos N] [--cada N] [--salida ruta]` (`scripts/correr.ts`):
  - Muestra el progreso y el desglose final.
  - Guarda el proyecto con el horario en `resultados/<nombre>-<tipo>-s<semilla>.json`. La carpeta está en `.gitignore`.
  - Ese archivo se puede revisar con `npm run evaluar`.
- Pruebas (`npm test`):
  - `src/algoritmo/memetico.test.ts`: azar, genes y dominio, operadores, misma semilla con el mismo resultado, elitismo que nunca empeora al mejor (en memético y en genético), fijas inmóviles, AG sin búsqueda local, cancelar y paro sin mejora.
  - `scripts/algoritmo-datos.test.ts`: el ejemplo mini, desde cero, llega a 0 duras.

Qué se tomó de Jat y Yang (2008) y qué se adaptó.

> **PENDIENTE DE REVISAR CONTRA EL PDF ANTES DE CITAR.** Esta lista se escribió a partir de la descripción del equipo, no del texto del artículo. No se pudo descargar el PDF: el repositorio de Brunel rechazó la conexión y CORE y Academia negaron el acceso.
> - Copia abierta: https://bura.brunel.ac.uk/bitstream/2438/5842/2/Fulltext.pdf
> - Referencia: S. N. Jat y S. Yang, "A Memetic Algorithm for the University Course Timetabling Problem", 20th IEEE ICTAI, 2008, pp. 427–433, doi:10.1109/ICTAI.2008.126.

- Tomado:
  - Algoritmo genético con dos búsquedas locales, LS1 y LS2.
  - Selección por torneo de tamaño 2.
  - Cruza con probabilidad 0.8.
  - Mutación con probabilidad 0.5, que aplica un movimiento de un vecindario elegido al azar.
  - Vecindarios N1 (mover un evento), N2 (intercambiar dos) y N3 (permutar tres entre tres casillas).
  - LS1:
    - Para los eventos con violaciones duras, prueba N1, N2 y N3 en ese orden y acepta el primer movimiento que las reduzca.
    - Sin duras, hace lo mismo con las blandas sin crear duras.
    - Tope de 200 pasos.
  - LS2: elige al azar el 20% de las casillas de tiempo, toma la más penalizada, intenta mover sus eventos y aplica los cambios solo si en conjunto mejoran.
  - Búsqueda local a cada individuo inicial y a todos los hijos (fracción 1.0).
- Adaptado:
  - Esquema generacional con elitismo (los 2 mejores pasan); el artículo usa estado estacionario.
  - Genes de duración variable (bloques de 1 a 2 h de la partición preferida) en lugar de eventos de una casilla; subgrupos y clases fijas.
  - Dominio de salones filtrado por capacidad y equipo.
  - Cruza por grupo: el hijo copia el horario completo de cada grupo de uno de los padres.
  - Vecindarios muestreados:
    - N1 con los 8 mejores lugares según una estimación de choques.
    - N2 y N3 con 4 compañeros cada uno (la mitad del mismo grupo).
    - El tope de pasos cuenta movimientos evaluados.
  - LS2 mueve cada bloque al mejor de 5 lugares al azar.
  - Aptitud jerárquica (duras y luego blandas) con las reglas de ISyTE.
  - Paro por generaciones o por generaciones sin mejora.

Función de aptitud (implementada en `src/algoritmo/`, noviembre de 2026):
- Archivos:
  - `indice.ts`: `prepararIndice(proyecto)` traduce los ids a números y precalcula máscaras de bits por día (bit h = casilla de h a h + 1) para turnos, horario permitido, `ocupado` y `prefiereNo` de profesores, `ocupado` de salones, restricciones y las horas bloqueadas por grupo (para los huecos).
  - `aptitud.ts`: `evaluar(indice, horario, { detalle?, excluir? })`, `evaluarProyecto(proyecto, opciones)` y `compararAptitud(a, b)`.
  - `reglas.ts`: catálogo de reglas (claves, duras o blandas, nombres en español). Las claves de las blandas son las de `Pesos`.
- Resultado: `duras` (total de violaciones duras), `blandas` (penalización ponderada), `desglose` por regla (`cantidad` y `penalizacion`), `excluidas` y, con `detalle: true`, `violaciones` con grupo, materia, componente, subgrupo, profesor, salón, día, hora, clases involucradas y un mensaje legible.
- Unidades: cada regla dura se cuenta en horas en violación. Las blandas, en la unidad de su regla × peso.
- Reglas duras: `fueraDeHorario`, `restriccionObligatoria`, `horasSinCubrir` (horas que faltan o sobran por asignación y subgrupo), `claseSinAsignacion` (sin asignación, subgrupo incongruente, profesor distinto al asignado o referencia desconocida), `choqueGrupo`, `choqueProfesor`, `choqueSalon`, `salonOcupado`, `disponibilidadProfesor`, `maxHorasDia`, `capacidad`, `computadoras` y `proyector`.
- Comparación jerárquica: primero `duras` y, si empatan, `blandas`.
- `excluir` deja reglas fuera de los totales; siguen en el desglose.
- Rendimiento: tablas de ocupación por grupo (completo, A y B), profesor y salón (6 días × 24 horas) que se reutilizan entre llamadas, y un caché de ids por posición del horario. La ruta rápida no crea objetos por clase; el texto de las violaciones solo se arma con `detalle: true`, en el mismo recorrido. Con `horario-real.json` (127 clases) tarda unos 40 a 50 µs por evaluación sin detalle en Node.
- Pruebas (`npm test`, con Vitest): `src/algoritmo/aptitud.test.ts` tiene casos hechos a mano sobre `prueba-util.ts` para cada regla dura y blanda, subgrupos, clase virtual, partición flexible, profesor `null`, comparación jerárquica y la equivalencia con y sin detalle. `scripts/aptitud-datos.test.ts` evalúa los archivos de datos.
- `npm run evaluar -- <proyecto.json> [--excluir regla1,regla2] [--todas]` (`scripts/evaluar.ts`) imprime el desglose, los totales, el tiempo por evaluación y las violaciones (hasta 10 por regla; `--todas` para verlas todas). Las reglas de `--excluir` no suman a los totales y se muestran aparte como excluidas.

## 6. Interfaz (9 pantallas)

Diseño general: menú izquierdo (Datos: Mapa curricular, Grupos y asignaciones, Restricciones, Profesores, Salones, Configuración; Resultados: Horarios, Vista general), contenido al centro, panel derecho con pestañas Detalles y Algoritmo. Barra superior: Abrir, Guardar, Importar JSON, Exportar, Ejecutar.

Responsivo (diciembre de 2026; `App.tsx`, `BarraSuperior.tsx`, `menuAbierto` y `panelAbierto` en `useInterfaz`):
- Desde `xl` (1280 px) se ven las tres columnas. Entre `lg` y `xl` el panel derecho es un cajón que se abre con el botón de panel de la barra; debajo de `lg` (tablet vertical y celular) el menú también es un cajón, con el botón de menú.
- El cajón del panel se abre solo al abrir un formulario (Agregar, Quitar, editar) o al elegir una clase, y se cierra al terminar el formulario, al cambiar de pantalla y al empezar a colocar con clic (para ver la cuadrícula). Colocar una clase la deja seleccionada sin volver a abrirlo.
  - También se cierra al empezar a arrastrar (`setArrastre` con un movimiento), en el turno siguiente al `dragstart` para no cancelar el arrastre. Antes (hasta el 6 de diciembre de 2026) solo lo cerraba colocar con clic: el fondo oscuro del cajón (`fixed inset-0`) quedaba encima de la cuadrícula y no dejaba soltar un bloque arrastrado desde por asignar. Desde `xl` el panel no es cajón y sigue a la vista, así que soltar una clase en él para regresarla funciona igual. El humo lo revisa: arrastrar cierra el cajón y quita el fondo, la cuadrícula muestra la vista previa y la zona para regresar sigue activa en el panel.
- Barra superior: debajo de `xl` las acciones son solo íconos (con `title`; el texto sigue para lectores de pantalla); debajo de `md`, carrera, origen y acciones bajan a una segunda fila.
- Profesores, Salones y Grupos apilan la lista y el detalle debajo de `md`. La cuadrícula conserva su ancho mínimo y se desplaza de lado dentro de su caja.
- En pantallas táctiles, colocar en Horarios funciona con toques (modo de clic); arrastrar bloques y pintar un rectángulo con el pincel siguen siendo de mouse.

1. Mapa curricular: columnas por semestre, tarjetas de materia con HC, HL, HT y requisitos; agregar y quitar semestres y materias.
2. Grupos y asignaciones: tabla de grupos; para el grupo seleccionado, tabla materia, componente, horas y profesor (select). Marca componentes sin profesor.
3. Restricciones: lista con nombre, días, desde, hasta, tipo y a quién aplica; vista previa semanal. Se dibujan en todas las cuadrículas y solo se quitan desde aquí. Las que se crean aquí aplican a todos los grupos.
4. Profesores: lista + cuadrícula con pincel "No disponible" (rojo) y "Prefiere no" (ámbar); clases asignadas en azul; resumen de horas.
5. Salones: lista + cuadrícula de ocupación por otros programas (rojo); capacidad, tipo, edificio, computadoras y proyector.
6. Configuración: días activos, hora inicial y final (7 a 21 por defecto), periodo, formato de exportación. Hoy solo tiene preferencias del navegador, en dos secciones: Apariencia (tema) y Edición manual (fijar lo que se acomoda a mano) (ver abajo).
7. Horarios: por grupo, profesor o salón. Edición manual: los bloques por asignar en el panel se arrastran a la cuadrícula (o clic en el bloque y luego en la casilla), las clases se mueven arrastrándolas y se regresan al panel. Choques marcados en vivo; clases colocadas a mano quedan fijas (detalle abajo, en "Acomodar a mano").
8. Vista general: por día, columnas = salones y filas = horas (nada se encima); opción de semana completa.
9. Ejecutar: guardar y validar con `validarFactibilidad` (errores bloquean, avisos no), progreso con generación y mejor aptitud, cancelar, resultado con las penalizaciones principales.

Nombre de una clase (`nombreClase` en `src/modelo/index.ts`), igual en Detalles, Evaluación, los mensajes de las violaciones y la exportación: grupo, materia, letra del componente (C, L o T) y, si es subgrupo, su letra: "931 · Matemáticas Discretas L · A". Sin componente (misma materia, bloque largo, laboratorio antes que la clase): "931 · Matemáticas Discretas · A" (`nombreMateriaGrupo`). En la cuadrícula, el subgrupo es una etiqueta pequeña A o B en la esquina del bloque.

Colores de la cuadrícula: blanco disponible, rojo no disponible u ocupado, ámbar prefiere no, gris rayado restricción, azul clase, borde rojo choque, candado y contorno punteado para clase fija (hasta diciembre de 2026 era un alfiler). En el modo oscuro, cada color tiene su versión oscura (ver "Modo oscuro").

Implementado en la rama `interfaz` (diciembre de 2026; alcance para la entrega del jueves):
- Estructura:
  - `App.tsx`: barra superior, menú lateral, pantalla al centro y panel derecho.
  - `useInterfaz` (`src/store/interfaz.ts`) guarda la pantalla activa (sin router), la vista de Horarios, la clase seleccionada, el origen del proyecto (`sintetico`, `publicado`, `archivo`, `corrida` o `nuevo`), la corrida, lo que se edita en cada pantalla (profesor, grupo) la copia del proyecto completo al abrirlo (`proyectoAlAbrir`, para Restablecer y "(modificado)"; no va en el JSON) y el proyecto tal como estaba al abrirlo o al último Guardar (`guardado`, la misma referencia; hay cambios sin guardar si el actual no es ese, `haySinGuardar`). Hasta el 4 de diciembre de 2026 solo se copiaban los profesores y las asignaciones.
  - `useProyecto` sigue siendo la única fuente del proyecto.
  - Panel derecho, pestaña Detalles (diciembre de 2026): su contenido depende de la pantalla.
    - En Horarios, la clase seleccionada con su recuadro para acomodarla; sin clase seleccionada, los bloques por asignar (ver "Acomodar a mano"). En las pantallas sin formularios, la clase seleccionada, como antes.
    - En Mapa curricular, Grupos y asignaciones y Salones lleva los formularios y sus confirmaciones (`PanelMapa`, `PanelGrupos`, `PanelSalones`, exportados desde cada pantalla). Antes se abrían en el centro.
    - Su estado vive en `useInterfaz` (`panelMapa`, `panelGrupos`, `panelSalones`), no en la pantalla; así el humo los abre y los revisa con el render completo. `cargar` los cierra.
    - Al abrir uno, la pestaña pasa a Detalles. Los campos van uno debajo de otro, al ancho del panel.
    - Mientras corre el algoritmo, el formulario queda dentro de un `<fieldset disabled>`, con una nota.
  - De los editores de datos están activos Mapa curricular, Grupos y asignaciones, Restricciones, Profesores y Salones. La Vista general aparece en el menú desactivada ("pronto"). Configuración está activa desde diciembre de 2026, solo con Preferencias.
- Al abrir, carga el respaldo de localStorage; si no hay, `datos/sintetico.json`. Arranca en Horarios con el grupo 931.
  - `cargar(proyecto, origen, alAbrir = proyecto)` toma la copia al abrir. Si el respaldo viene de un ejemplo (origen `sintetico` o `publicado`), `abrirRespaldo` usa como copia el ejemplo (`ejemplo(origen)`), no el respaldo: después de recargar la página sigue "(modificado)" y Restablecer regresa al ejemplo. Con otro origen (`archivo`, `corrida` o `nuevo`), la copia es la que guarda el respaldo (`alAbrir`, diciembre de 2026); un respaldo de antes, sin ella, usa el propio respaldo. Así, un proyecto nuevo, un archivo abierto o uno que ya pasó por una corrida conservan su base al recargar. El respaldo también guarda si había cambios sin guardar (`sinGuardar`).
- Barra superior:
  - Carrera y periodo leídos de `configuracion` del proyecto cargado. Al hacer clic se editan los dos (`DatosProyectoEditor`; texto sin espacios en los extremos y no vacío, `cambiarDatosProyecto` y `validarDatosProyecto` en `src/lib/proyecto.ts`); se desactiva mientras corre el algoritmo. Luego, una etiqueta con el origen (ejemplo sintético, horario publicado, archivo abierto u horario generado). La etiqueta agrega "(modificado)" si `cambiosDesdeAbrir` (`src/lib/cambios.ts`) encuentra algo distinto de la copia al abrir, y el título lo lista ("Desde que se abrió el proyecto cambió: …"):
    - profesores agregados o quitados;
    - la carrera o el periodo;
    - el nombre, la disponibilidad (`ocupado`, `prefiereNo`, `maxHorasDia`) o las materias de algún profesor (`mismosDatosProfesor`, sin importar el orden; ausente contra vacío sí es cambio);
    - el profesor o los subgrupos de alguna asignación (`subgrupos` ausente vale 1);
    - los salones, los grupos o las restricciones (agregados, quitados o con datos distintos; el orden de listas y casillas no cuenta);
    - las clases fijas (cuáles son y su día, hora, duración y salón).
    - Las posiciones de las clases no fijas no cuentan: una corrida las cambia todas y eso ya lo dice el origen.
  - Nuevo proyecto (diciembre de 2026): formulario bajo la barra (`FormularioNuevoProyecto`) con carrera, periodo y "Empezar con" (`proyectoNuevo` en `src/lib/proyecto.ts`, con el ejemplo sintético como base):
    - Plantilla ISyTE (`plantillaISyTE`): configuración, materias y salones del sintético; sin grupos, asignaciones, profesores ni horario. Restricciones, todas obligatorias y para todos:
      - las dos horas universitarias (`HORAS_UNIVERSITARIAS`: jueves de 11 a 12 y de 16 a 17);
      - Actividades ISyTE (`ACTIVIDADES_ISYTE`: jueves de 10 a 11).
      - Ya no copia las restricciones del sintético. Hasta diciembre de 2026 copiaba las dos por grupos con la lista vacía y su turno.
    - En blanco (`proyectoEnBlanco`): la configuración y las dos horas universitarias.
    - `crearGrupo` sigue agregando el grupo a las restricciones por grupos de su turno (ver `Restriccion.turno`). Las de la plantilla aplican a todos y no lo necesitan.
    - Si hay cambios sin guardar, avisa arriba del formulario y ofrece "Guardar antes". El proyecto nuevo se carga con origen `nuevo` ("Proyecto nuevo") y es la base de "(modificado)" y Restablecer, también después de recargar.
  - Abrir (`.json`, con revisión de la forma) y Guardar (descarga `crono-<periodo>.json` y marca el proyecto como guardado).
  - Cargar ejemplo (sintético) y Cargar horario publicado (`datos/horario-real.json`). Los dos van incluidos en el build.
  - Ejecutar.
- Listas de las pantallas de datos (`componentes/ListaConBusqueda.tsx`): campo "Buscar por id" (`filtrarPorId` en `src/lib/listas.ts`, sin distinguir mayúsculas; en Profesores, "Buscar por id o nombre"), desplazamiento propio y el conteo ("3 de 18"). Así sirven con cualquier cantidad de profesores, salones o grupos.
- Ids únicos (`src/lib/ids.ts`): `validarIdNuevo` revisa el id que escribe el usuario al crear algo (no vacío, sin espacios al inicio o al final y sin repetir, sin distinguir mayúsculas). `revisarIds` da un error `idRepetido` por cada id repetido exacto en materias, grupos, profesores, salones, restricciones o clases; se suma a la validación previa de Ejecutar y bloquea Correr.
- Respaldo en localStorage medio segundo después de cada cambio del proyecto, de su origen, de la copia al abrir o de Guardar. Va con try/catch, así que la app funciona aunque no haya almacenamiento.
- Evaluación compartida (`src/lib/evaluacion.ts`): `evaluar` con detalle, una vez por proyecto y origen. Con el horario publicado excluye las reglas de profesor (`EXCLUIR_HORARIO_PUBLICADO` en `reglas.ts`, la misma lista de `npm run experimentos`) y muestra la nota `NOTA_HORARIO_PUBLICADO` con el porqué.
- `componentes/cuadricula/Cuadricula.tsx`: días y horas de la configuración. El rango se amplía si una clase queda fuera, como la virtual de 21 a 23.
  - Acomodo (`acomodarBloques`, con pruebas): el grupo completo usa la columna entera; los subgrupos van a media columna (A a la izquierda, B a la derecha, como en EduPage); los bloques encimados se reparten en carriles.
  - Color por materia: tono por ángulo dorado según el lugar de la materia en el proyecto.
  - Sombreados: restricciones obligatorias rayadas, `ocupado` en rojo y "prefiere no" en ámbar.
  - Texto de las tarjetas (diciembre de 2026): título de la materia y, abajo, la letra del componente y el detalle (salón y profesor en la vista por grupo, grupo y salón en la vista por profesor, grupo y profesor en la vista por salón). El profesor con nombre se muestra solo por su nombre (`nombreCortoProfesor`); el id va en el `title` ("E45-201 · P03 · Ana", `detalleCompleto`). En bloques de 2 h o más el detalle puede ocupar dos líneas.
    - Antes el detalle llevaba "P03 · Ana" al final, en una sola línea cortada con "…": en columnas angostas el nombre no se veía y parecía que no se guardaba. Los datos sí llegaban.
  - Marcas en los bloques: borde rojo si la clase participa en una violación dura que cuenta, y candado con contorno punteado si es fija (la barra izquierda de color sigue sólida).
  - Modo de acomodar (prop `acomodar`, solo en Horarios): clic en una casilla, soltar en ella lo que se arrastra y clases arrastrables (HTML5 nativo). Con algo por colocar o arrastrándose, cada casilla de inicio lleva `data-estado` (`ok` en verde, `choque` en rojo, `fuera` sin color y sin soltar) y los bloques dejan pasar los eventos a la casilla de abajo.
  - Modo de pintar (prop `pintar`, en Profesores y Salones): clic o arrastre en rectángulo sobre las casillas del horario configurado (una sola llamada al soltar), y clic en el encabezado de un día o en una hora para la columna o la fila completa. Los bloques se ven encima pero no reciben eventos, así se puede pintar debajo de una clase. Las horas fuera de `horaInicio`–`horaFin` (la clase virtual de P02) se ven pero no se pintan. Los listeners de `window` (`pointerup` pinta, `pointercancel` cancela) solo existen mientras se arrastra y se quitan al desmontar.
- Horarios: selector de grupo, profesor o salón, horas-salón y número de clases con violación dura. Sin grupos, profesores o salones, dice cuáles faltan y dónde se agregan.
  - "Limpiar horario" (`limpiarHorario` y `resumenLimpiar` en `src/lib/proyecto.ts`): quita las clases no fijas de todo el horario y conserva lo demás, con confirmación ("Se quitarán 124 clases no fijas de todo el horario (todos los grupos). La clase fija se queda."). Se desactiva si no hay clases no fijas o mientras corre el algoritmo. El clic en un bloque muestra en el panel Detalles sus datos y las violaciones en que participa (sin las blandas con peso 0, que están desactivadas).
- Acomodar a mano en Horarios (diciembre de 2026; lógica en `src/lib/colocar.ts`, interfaz en `src/pantallas/Acomodo.tsx`; no cambia el algoritmo, las reglas ni `datos/`):
  - Bloques por asignar (`bloquesPorAsignar`): por cada asignación y subgrupo (A y B si lleva `subgrupos: 2`), las horas del componente que no cubren sus clases del horario, partidas con `particion` (un taller de 4 h a medio cubrir da solo los 2 h que faltan). Cada bloque lleva una clave estable, profesor y duración.
  - Panel derecho de Horarios sin clase seleccionada (o tras clic en una casilla vacía): `PorAsignar`, con "N bloques por asignar (H h)" de lo que se ve (`delaVista`: el grupo, el profesor o, en la vista por salón, todos) y el interruptor "Ver todos" (`useInterfaz.porAsignarTodos`).
  - Colocar: arrastrar un bloque del panel a una casilla, o clic en el bloque y luego en la casilla (`useInterfaz.colocando`; Escape o Cancelar lo quitan). `colocarBloque` crea una clase fija (no fija con la preferencia "Fijar lo que acomodo a mano" apagada) con el profesor de la asignación y un id `<grupo>-<materia>-<componente>[-A|B]-m<n>`; queda seleccionada.
    - Salón: en la vista por salón, el de la vista. En las otras, `elegirSalon`: el libre (`salonLibre` de `salones.ts`, que también usa `salonesAlternativos`: sin `ocupado`, sin restricción obligatoria por salones y sin otra clase) que cumpla capacidad y equipo, el de menor capacidad. En HC y HT primero los salones sin computadoras y una sala de cómputo solo si no hay otro libre (`salaComputoSinLaboratorio`). Si ninguno que cumpla está libre, el primero que cumpla y el aviso "E45-301 está ocupado a esa hora."; si ninguno cumple, el primer salón físico con su aviso. El aviso sale arriba de la cuadrícula (`useInterfaz.avisoColocar`).
  - Mover: arrastrar una clase a otra casilla, o "Mover" en Detalles y clic en la casilla (`moverClase`). Queda fija; con la preferencia apagada, conserva si era fija o no (lo mismo al cambiar el salón). En la vista por salón toma el salón de la vista; en las otras conserva el suyo si está libre a la nueva hora y si no usa `elegirSalon`, con su aviso.
  - Regresar: soltar una clase en el panel (`ZonaRegresar`) o "Quitar del horario" en Detalles (`regresarClase`): sale del horario y sus horas vuelven a por asignar.
  - Detalles de la clase en Horarios: select de salón (`salonesParaClase`: los físicos que cumplen, más el actual, marcados "(ocupado)" o "(no cumple)"; `cambiarSalonClase` la deja fija), Mover y Quitar del horario.
  - Vista previa (`vistaPrevia`): mientras se coloca o se arrastra, cada casilla de inicio es `ok` si poner ahí el bloque, con el salón que tendría, no sube las violaciones duras respecto al horario sin él, `choque` si las sube y `fuera` si se sale de `horaInicio`–`horaFin` (ahí no se puede soltar). Se puede soltar en rojo; la evaluación se actualiza al momento. Las duras se cuentan sin `horasSinCubrir` (colocar un bloque las baja en su duración y cancelaría un choque nuevo del mismo tamaño) ni las reglas excluidas del proyecto. Usa `prepararIndice` una vez y `evaluar` por casilla (unas 70).
  - Todo pasa por `actualizar()` y marca "(modificado)" (las clases fijas cuentan). Mientras corre el algoritmo no hay modo de clic, nada se arrastra y los botones se desactivan. `cargar` limpia el estado del acomodo.
  - Al ejecutar con "respetar fijas", lo colocado a mano no se mueve y el algoritmo programa solo las horas que faltan.
- Fijar y desfijar (modo corrección, `src/lib/fijas.ts`, diciembre de 2026):
  - En Detalles, botón Fijar o Desfijar de la clase seleccionada (`fijarClases`; no la mueve). En la vista por grupo de Horarios, "Fijar todas las de este grupo" y "Desfijar todas las de este grupo", con el conteo de fijas y la nota: al volver a ejecutar, lo no fijo se acomoda desde cero y, con "respetar fijas", las fijas se quedan donde están.
  - Qué hace el algoritmo (revisado en `prepararProblema`, sin cambiarlo): con `respetarFijas`, las fijas son genes inmóviles y sus horas se descuentan; todas las clases no fijas del proyecto se ignoran y sus horas se programan desde cero, con la partición preferida, en salones físicos que cumplen y dentro de `horaInicio`–`horaFin`. Una clase desfijada nunca queda "sin lugar".
  - Por eso, al desfijar una clase en salón virtual o fuera del horario (`avisoAlDesfijar`), se avisa sin bloquear. Nada se avisa antes de desfijar: ver el 931 en Horarios no muestra ningún aviso.
    - Detalles: después de presionar Desfijar en una clase que lo amerita, dice qué hará el algoritmo (`textoAvisoDesfijar`): la pondrá en un salón físico dentro del horario y dejará de ser en línea. Si es virtual y fuera del horario (931 Metodología T, lunes de 21 a 23), agrega que mientras no se ejecute la evaluación la marca `fueraDeHorario` (2 h), porque la exención es solo para una clase fija en salón virtual. El aviso se va al volver a fijarla o al elegir otra clase.
    - Horarios: después de "Desfijar todas las de este grupo", si alguna estaba en salón virtual, dice una sola vez cuáles dejarán de ser en línea (`AvisoDesfijadas`, con Entendido).
    - Horarios, en cualquier vista: mientras una clase esté desfijada y fuera del horario (`desfijadasFueraDeHorario`), muestra "<clase> está desfijada y fuera del horario; ejecuta para reacomodarla." (`textoDesfijadaFuera`). Desaparece al ejecutar (el algoritmo la pone dentro del horario) o al volver a fijarla.
  - Cuenta para "(modificado)" (el conjunto de fijas y su lugar). Mientras corre el algoritmo, los botones se desactivan.
- Profesores (`src/pantallas/Profesores.tsx`; edita la disponibilidad, no cambia el algoritmo, las reglas ni `datos/`):
  - A la izquierda, la lista con las horas asignadas contra las casillas disponibles de `revisarDisponibilidadProfesores`, con marca roja si no caben y ámbar si caben con menos de 20% de margen.
  - Al centro, la cuadrícula del profesor (`armarVista` por profesor): restricciones obligatorias rayadas, `ocupado` en rojo, "prefiere no" en ámbar y las clases del horario actual en azul, sin editar.
  - Pinceles No disponible (escribe en `ocupado`), Prefiere no (`prefiereNo`) y Borrar. La lógica es la función pura `aplicarPincel` (`src/lib/pincel.ts`): los dos pinceles se excluyen, Borrar quita de los dos y las listas quedan sin duplicados y ordenadas por día y hora. Cada clic o arrastre es un solo `actualizar` del store, así que se respalda en localStorage y sale en Guardar.
  - `maxHorasDia`: entero de 1 a `horaFin - horaInicio`; vacío lo quita (sin límite). Un valor fuera de rango no se guarda y se marca el campo.
  - Campo "Nombre" bajo el título (se guarda al salir del campo o con Enter, y también si se desactiva porque empieza una corrida o si se desmonta sin haber salido del campo; compara con el nombre vigente para no escribir dos veces). En toda la interfaz el profesor se muestra "P05 · Nombre" o "P05": la lista (con su nombre, y la búsqueda lo encuentra), el título, los selects y avisos de Grupos y asignaciones, el selector y las tarjetas de Horarios, Detalles, Evaluación y la validación y la tabla por grupo de Ejecutar.
  - Restablecer regresa el nombre, `ocupado`, `prefiereNo`, `maxHorasDia` y `materias` del profesor a la copia tomada al abrir (archivo, ejemplo o el respaldo con que arranca la app). Desde diciembre de 2026 la copia sobrevive a recargar la página (el respaldo la guarda).
  - Aviso si el horario actual tiene clases del profesor en horas no disponibles o por encima de `maxHorasDia`, con un botón para ir a Ejecutar. Sale de las violaciones de `disponibilidadProfesor` y `maxHorasDia` de la evaluación compartida, filtradas por profesor (`violacionesDelProfesor`), así que siempre coincide con Evaluación. No mueve clases.
  - Debajo, la revisión de `revisarDisponibilidadProfesores` del profesor (si sus horas caben y con qué margen), recalculada en cada edición.
  - Mientras corre el algoritmo, pinceles, campo, Restablecer, cuadrícula y los botones Agregar y Quitar se desactivan.
  - Sin profesores (horario publicado), un mensaje y el botón Agregar profesor.
  - Agregar y quitar (`src/lib/profesores.ts`, diciembre de 2026):
    - "Agregar profesor" crea el siguiente código (`siguienteIdProfesor`: el mayor P## más 1, con al menos 2 dígitos; P99 sigue con P100; no rellena huecos), disponible toda la semana, sin `maxHorasDia` y sin `materias` (puede impartir cualquiera). Queda seleccionado. Restablecer no aplica: no estaba al abrir.
    - "Quitar profesor" pide confirmación (`Confirmacion`, un recuadro en la pantalla) con lo que pasará: cuántas asignaciones tiene, cuántas clases (y fijas) hay en el horario y de qué restricciones sale. Al confirmar (`quitarProfesor`), sus asignaciones y sus clases, fijas incluidas, quedan con `profesor: null` sin moverse, y su id sale de las restricciones por profesores. Una restricción cuya lista queda vacía se conserva y no aplica a nadie.
    - Se selecciona el siguiente de la lista (`vecinoAlQuitar`); si Horarios mostraba a ese profesor, pasa al primero.
  - Sección "Materias que puede impartir":
    - Arriba, el interruptor "Puede impartir cualquier materia". Encendido: sin campo `materias` y sin casillas. Al apagarlo, la lista empieza con las materias que hoy tiene asignadas (`materiasAsignadas`; puede quedar vacía).
    - Casillas con las materias del proyecto por semestre (las optativas, marcadas), con atajos Todas y Ninguna por semestre. Desmarcar todas deja `materias: []`: no puede impartir ninguna. Se guarda en el orden de `proyecto.materias`.
    - Etiqueta "asignada" en las que imparte hoy, en rojo si no están permitidas, y el conteo de asignadas no permitidas.
- Grupos y asignaciones (`src/pantallas/Grupos.tsx`; no cambia el algoritmo, las reglas ni `datos/`):
  - A la izquierda, la lista de grupos con marca roja si tienen asignaciones con un profesor que no puede impartir la materia, y ámbar si tienen componentes sin profesor (solo si el proyecto tiene profesores: con el horario publicado no se marca nada y sale una nota).
  - Tabla del grupo (`filasDelGrupo`, en el orden de `grupo.materias` y C, L, T): materia, componente (con "A y B" si va en subgrupos), horas (con "× 2") y profesor.
  - El select ofrece "Sin profesor" y los que pueden impartir la materia (`profesoresPara`). Si el actual no puede, aparece también, marcado "no puede impartir", y la fila va en rojo; esa asignación es un error de la validación previa y Correr queda desactivado.
  - Al cambiar el profesor, `cambiarProfesorAsignacion` cambia la asignación y todas sus clases del horario (los dos subgrupos y también las fijas, que conservan día, hora y salón; si no, la evaluación marcaría `claseSinAsignacion`). Horarios y Guardar muestran el profesor nuevo. La interfaz todavía no tiene exportar a xlsx o csv.
  - Aviso con "Ir a Ejecutar" si las clases del grupo quedan con violaciones duras de profesor (`choqueProfesor`, `disponibilidadProfesor`, `maxHorasDia`), tomadas de la evaluación compartida del proyecto ya modificado (`violacionesProfesorDeClases`). Si todas las clases involucradas son fijas (`soloFijas`), dice "Estas clases son fijas; volver a ejecutar no lo resuelve." No mueve clases.
  - Mientras corre el algoritmo, los selects, el campo de alumnos y los botones Nuevo, Quitar, "Agregar materia al grupo" y "Quitar del grupo" se desactivan.
  - Materias de cada grupo (`grupo.materias`; lógica en `src/lib/grupos.ts`, diciembre de 2026):
    - "Quitar del grupo" en la primera fila de cada materia abre la confirmación en el panel derecho (`ConfirmarQuitarMateria`, con `resumenQuitarMateriaDelGrupo`): "¿Quitar Metodología de la Investigación del 931?" y cuántas asignaciones y clases se borran, con las fijas. `quitarMateriaDelGrupo` la saca de `grupo.materias`, de sus asignaciones y de sus clases (fijas incluidas); no toca otros grupos ni `Profesor.materias`.
    - "Agregar materia al grupo" abre en el panel `FormularioAgregarMaterias`: casillas con las materias que el grupo no lleva (`materiasParaAgregar`), por semestre, primero el suyo ("(el suyo)") y luego los demás en orden; dentro de cada uno, las obligatorias y después las optativas, marcadas. `agregarMateriasAlGrupo` las pone al final de `grupo.materias` con sus asignaciones sin profesor y los subgrupos de `subgruposNecesarios` (`asignacionesDelGrupo`), sin duplicar.
    - La tabla marca junto al nombre las optativas ("optativa") y las de otro semestre ("de 4.º") (`etiquetasMateria`).
    - Aviso informativo, no error (no marca la lista ni bloquea Correr): "No lleva: Metodología de la Investigación" con las obligatorias de su semestre que el grupo no lleva (`materiasFaltantes`). En el sintético sale en el 932.
    - El estado del panel vive en `panelGrupos` (`agregandoMateria`, `quitandoMateria`); seleccionar otro grupo lo cierra.
  - Crear, editar y quitar grupos (`src/lib/grupos.ts`, diciembre de 2026):
    - "Nuevo grupo" abre su formulario en el panel derecho: el usuario elige el semestre (`semestresDisponibles`: de 3 a 9 desde diciembre de 2026, solo los que tienen materias no optativas) y el turno, y escribe los alumnos; la clave se muestra antes de crear (`siguienteClave`). `crearGrupo`:
      - lo inserta en orden (`compararGrupos`), con el turno de la clave y las materias marcadas en el formulario (`DatosGrupoNuevo.materias`, en el orden del catálogo). El formulario lista las no optativas de su semestre, todas marcadas; al cambiar de semestre se vuelven a marcar. Se puede crear sin ninguna. Sin el campo, `materiasDelSemestre(...)`, como antes;
      - crea una asignación por materia y componente con horas (en el orden C, T, L del generador), con `profesor: null` y los subgrupos de `subgruposNecesarios` (`asignacionesDelGrupo`; una prueba comprueba que da las mismas asignaciones que `scripts/generar-sintetico.ts`, que no se tocó). Si ni la mitad cabe en un salón, va entero y la validación lo marca con `salonQueCumpla`;
      - lo agrega a las restricciones por grupos que reciben su turno (Actividades ISyTE; con `turno: null` no entra) y guarda `turno` en ellas.
    - Los alumnos se editan (entero de 1 o más; `cambiarAlumnos`); si cambian los subgrupos que pide la regla, sale el mismo aviso "Recalcular subgrupos" de Salones. El turno se muestra y no se edita: siempre coincide con la clave.
    - "Quitar grupo" con confirmación en el panel derecho (`ConfirmarQuitarGrupo`): borra sus asignaciones y sus clases, fijas incluidas, diciendo cuántas fijas son, y sale de las restricciones por grupos (que guardan su turno antes; la lista vacía se conserva). Se selecciona el siguiente; si Horarios lo mostraba, pasa al primero.
- Mapa curricular (`src/pantallas/MapaCurricular.tsx`, diciembre de 2026; lógica en `src/lib/materias.ts`; no cambia el algoritmo, las reglas ni `datos/`):
  - Una columna por semestre (`semestresDelMapa`: los que tienen materias o grupos) con una tarjeta por materia: nombre, HC, HL y HT, cómputo (si tiene laboratorio), proyector y en qué grupos está. Las optativas van aparte al final de su columna, con borde punteado.
  - Las tarjetas no tienen botones. Clic (o Enter) en una tarjeta la abre en el panel derecho y la resalta; "Agregar materia" (arriba, o el botón de cada columna) abre ahí el formulario vacío con ese semestre. Es el mismo formulario (`FormularioMateria`, controlado: el borrador vive en `panelMapa`): nombre, semestre (3 a 9), HC, HL y HT (enteros de 0 a 20 y al menos una hora, `validarMateria`), cómputo, proyector y optativa. Al agregar, el id se genera del nombre (`idDeMateria`: slug sin acentos, único sin distinguir mayúsculas, con -2, -3…). **Editar nunca cambia el id.** Al editar, los botones son Guardar y "Quitar materia"; al agregar, Agregar y Cancelar.
  - Lógica del panel en `src/lib/panel-mapa.ts` (funciones puras sobre el estado del panel y el proyecto):
    - Guardar aplica directo si no cambia ningún grupo; si cambia alguno, la confirmación sale en el panel, debajo del formulario. Lo mismo al agregar, al mover y al quitar (que siempre confirma).
    - Al confirmar, agregar deja abierta la materia nueva, editar recarga el formulario y quitar lo cierra.
    - La operación pendiente se guarda como dato (`OperacionMateria`) y se resuelve contra el proyecto vigente. Escribir en el formulario la descarta.
    - El título dice "¿Mover X a 7.º semestre?" si solo cambió el semestre.
    - Desmarcar "Optativa" ya quita la marca. Antes el formulario mandaba los datos sin `optativa` y la materia seguía como optativa.
  - Cambios sin guardar (`hayCambiosSinGuardar`: compara lo que se guardaría, sin contar los espacios del nombre en los extremos):
    - Antes de abrir otra tarjeta, el formulario vacío o mover otra materia, avisa en el panel: "Hay cambios sin guardar en X.", con Guardar (guarda y después abre lo pedido), Descartar y Cancelar.
    - Reordenar columnas o quitar un semestre recargan el formulario abierto con los datos nuevos. Si tenía cambios sin guardar, su confirmación (en el centro) lo dice: "Se descartan los cambios sin guardar de X."
  - Todo pasa por `aplicarMaterias(proyecto, materiasNuevas)`, que compara el catálogo de antes y el nuevo y devuelve el proyecto y el efecto. Una materia está "por semestre" en un grupo si no es optativa y es de su semestre.
    - Entra a un grupo la materia que pasa a estar por semestre en él (nueva, movida a su semestre u optativa que deja de serlo), con asignaciones sin profesor y subgrupos de `subgruposNecesarios` (`asignacionesDelGrupo`). Una materia que pasa a optativa se queda en los grupos que la tienen.
    - Sale la que estaba por semestre y cambia de semestre. Las agregadas a mano (optativas o de otro semestre) se respetan.
    - Quitar una materia la saca de todos los grupos, asignaciones y clases (fijas incluidas) y de `Profesor.materias`; si a un profesor la lista le queda vacía, el efecto lo dice ("P03 queda sin materias que pueda impartir.").
    - Cambiar horas afecta a todos los grupos que tienen la materia: un componente de 0 a más horas crea su asignación sin profesor; uno que pasa a 0 borra asignación y clases (fijas incluidas); uno que cambia de número conserva el profesor y quita sus clases no fijas. Si las fijas pasan de las horas nuevas, no se tocan y el efecto lo avisa.
  - Antes de aplicar, `ConfirmarCambioMapa` muestra `textoEfecto`, por ejemplo "Se agrega a 931 y 932 sin profesor (4 asignaciones)." o "Se quita de 931: 2 asignaciones y 2 clases (1 fija).". El conteo de fijas va entre paréntesis y, si la frase tiene varias partes, la última se separa con ", y" ("…: se borran 2 asignaciones y 2 clases (1 fija), y se quitan 2 clases no fijas para volver a programarlas, con el mismo profesor."). En el texto por grupo de reordenar columnas, que ya va entre paréntesis, queda "(6 asignaciones y 10 clases, 1 fija)". Si un cambio no toca ningún grupo (renombrar, una optativa), se aplica sin confirmar; quitar siempre confirma.
  - Mover materias y semestres (todo lo que se arrastra también se hace sin arrastrar; arrastre nativo de HTML5, sin dependencias). Las confirmaciones de columnas (reordenar, quitar semestre) siguen en el centro:
    - Arrastrar una tarjeta a otra columna, o elegir otro semestre en el panel, cambia su semestre (`moverMateria`) con la misma propagación y la confirmación en el panel: sale de los grupos del semestre anterior y entra a los del nuevo.
    - "Agregar semestre" agrega el siguiente número (`siguienteSemestre`), hasta 9.º porque la clave del grupo tiene un solo dígito. El semestre vacío vive solo en la sesión (`useInterfaz.semestresVacios`; `cargar` lo limpia): no cambia el proyecto ni marca "(modificado)".
    - "Quitar semestre" solo si no tiene grupos (`puedeQuitarSemestre`); si tiene materias, la confirmación dice que se borran (`quitarSemestre`, con `quitarMaterias`).
    - Reordenar columnas arrastrando el encabezado, o con las flechas "Mover columna a la izquierda o derecha" (`reordenarColumnas`): la posición es el número de semestre. Entre vecinas se intercambian; más lejos, las de en medio se recorren. Las materias cambian de semestre según su nueva columna; los grupos conservan su clave y su semestre y reciben las materias que ahora están en su semestre; las restricciones por semestre se quedan con su número. La confirmación dice qué semestres cambian ("4.º → 7.º, 5.º → 4.º…") y, por grupo, qué sale y qué entra (`textoEfectoPorGrupo`). Las columnas que quedan sin materias ni grupos se conservan como vacías (`columnasVacias`).
  - `AvisoSubgrupos` arriba (cómputo o proyector pueden cambiar los subgrupos). "(modificado)" cuenta "las materias". Mientras corre el algoritmo, todo se desactiva y nada se arrastra.
- Restricciones (`src/pantallas/Restricciones.tsx`, diciembre de 2026; lógica en `src/lib/restricciones.ts`; no cambia el algoritmo, las reglas ni `datos/`):
  - Las que se crean o editan aquí aplican a todos los grupos o a grupos elegidos. El id sale del nombre (`slugUnico` de `src/lib/ids.ts`, el mismo de `idDeMateria`).
  - Tabla con nombre, días, desde, hasta, tipo y a quién aplica ("Todos los grupos" o "Grupos 931, 941, 961").
  - Debajo, "La semana con todas las restricciones" (`sombrasDeRestricciones`): obligatorias para todos rayadas; obligatorias por grupos o semestres (con la lista no vacía) con un rayado más claro (sombra `restriccionAlgunos`, "Solo para algunos grupos" en la leyenda); preferentes en ámbar. Si coinciden, manda la de todos. Al pasar el mouse por una casilla, su `title` lista cada restricción y a quién aplica ("Actividades ISyTE: grupos 931, 941, 961"). Cada casilla de la cuadrícula lleva `data-sombra` y `data-casilla`.
  - Clic en una fila la abre en el panel derecho (`PanelRestricciones`, estado en `useInterfaz.panelRestricciones`). Formulario con nombre, días activos, desde, hasta, tipo y "Aplica a"; Guardar y Quitar (con confirmación en el panel), o Agregar y Cancelar.
    - "Aplica a": Todos los grupos (`aplicaA` todos) o Grupos elegidos (`aplicaA` grupos): casillas con todos los grupos ("931 · 3.º · matutino") y los atajos Todos, Matutinos, Vespertinos y Ninguno (`gruposDelAtajo`). Los ids se guardan en el orden del proyecto.
    - Si los marcados son del mismo turno (`turnoComun`), aparece "Agregar automáticamente los grupos nuevos de este turno": marcada guarda `turno`, desmarcada guarda `null`. Con turnos distintos no aparece y se quita `turno`; con Todos los grupos también. Al abrir una que no trae `turno`, la casilla sale marcada si se deduce (`borradorDe`).
    - Guardar sin cambios (mismo nombre, días, horas, tipo, alcance, grupos y casilla: `borradorSinCambios`) no escribe nada (`guardarBorrador`), así abrir Actividades ISyTE y guardar sin tocar no marca "(modificado)" por escribir un turno que se deducía.
  - Validación (`validarRestriccion`): nombre no vacío, al menos un día activo, horas enteras con desde < hasta, dentro de `horaInicio` y `horaFin` (hasta es exclusiva), y con grupos elegidos al menos uno marcado.
  - Según su alcance (`clasificar`): para todos o por grupos se editan y se quitan ("Aplicar a todos" ya no es un botón aparte: es elegir Todos los grupos); por profesores, salones o semestres, solo lectura, con la nota "Viene del archivo; esta pantalla solo edita restricciones para todos los grupos o para grupos elegidos."
  - Los cambios se ven en las cuadrículas y en la validación previa, que leen `proyecto.restricciones`. "(modificado)" cuenta "las restricciones". Mientras corre el algoritmo, todo se desactiva.
- Salones (`src/pantallas/Salones.tsx`, diciembre de 2026; lógica en `src/lib/salones.ts` y `src/lib/subgrupos.ts`; no cambia el algoritmo, las reglas ni `datos/`):
  - A la izquierda, la lista con búsqueda, con la capacidad y si es de cómputo. `capacidadPorConfirmar` sigue en los datos, pero la interfaz ya no lo muestra (diciembre de 2026: se quitaron el "?" de la lista y el "(por confirmar)" del campo).
  - Datos editables: edificio, tipo, capacidad (entero de 1 o más; desactivada si es virtual), computadoras, proyector y virtual. El id solo se escribe al crear. Cambiar la capacidad quita `capacidadPorConfirmar` (`cambiarSalon`).
  - La misma cuadrícula con pincel que Profesores (`Cuadricula` y `aplicarPincel`), con los pinceles Ocupado y Borrar: pinta `Salon.ocupado` (ocupado por otro programa). No hay "prefiere no". Las clases del horario actual van en azul.
  - Restablecer regresa los datos y las horas ocupadas del salón a la copia al abrir (`restablecerSalon`, `mismoSalon`).
  - Aviso con "Ir a Ejecutar" si el horario actual tiene clases del salón en horas ocupadas o que ya no caben (`violacionesDelSalon`: `salonOcupado`, `capacidad`, `computadoras` y `proyector`, de la evaluación compartida). No mueve clases.
  - "Recalcular subgrupos" (`AvisoSubgrupos`, también en Grupos y asignaciones):
    - El aviso sale si `subgruposNecesarios` da otro resultado que el de alguna asignación y esa diferencia no estaba al abrir (`diferenciasNuevas`). Así el horario publicado, que trae laboratorios con el grupo entero que no caben, no avisa al cargarlo; si avisa por otro cambio, esas se marcan "ya estaba al abrir".
    - El botón no ejecuta el algoritmo: `recalcularSubgrupos` vuelve a aplicar la regla a cada asignación con los salones y alumnos actuales, actualiza las que cambian (con 1 se borra `subgrupos`) y quita del horario sus clases no fijas. Las fijas afectadas no se tocan y se nombran en el resumen. Las que dan `null` (ni la mitad cabe) se dejan: las marca la validación con `salonQueCumpla`.
    - Nunca se recalcula en automático.
  - "Agregar salón" abre su formulario en el panel derecho; al agregar, el salón queda seleccionado. Id escrito por el usuario (`validarIdNuevo`: único sin distinguir mayúsculas) y capacidad. Se crea como aula con proyector, sin computadoras, sin edificio y libre (`agregarSalon`).
  - "Quitar salón" con confirmación en el panel derecho (`ConfirmarQuitarSalon`, con el nombre de cada fija arriba y su destino abajo):
    - Las clases no fijas del salón salen del horario.
    - Cada fija se puede mover a otro salón (conserva día y hora y sigue fija) o quitar del horario. Solo se ofrecen salones que cumplen capacidad y equipo (`salonCumple` con los alumnos del bloque) y están libres a esa hora: sin `ocupado`, sin restricción obligatoria por salones y sin otra clase, contando las elecciones de las otras fijas (`salonesAlternativos`). Dentro de `horaInicio`–`horaFin` solo físicos; fuera (la virtual de 21 a 23), solo virtuales. Sin opciones, la fija se quita.
    - `eleccionesIniciales` propone el primer salón libre para cada fija; si dos elecciones chocan (`eleccionesInvalidas`), no se puede confirmar.
    - Se borra el `salonPreferido` de los grupos que lo tenían y el id sale de las restricciones por salones (la lista vacía se conserva y no aplica a nadie).
  - La validación previa ya marca `salonQueCumpla`: con E45-LAB ISYTE en 20 lugares en el sintético, los laboratorios que ya no caben enteros (los de 931, 932, 961 y 982; la sala de cómputo más grande que queda es de 22) dan error y Correr se desactiva hasta recalcular.
  - Mientras corre el algoritmo, todo se desactiva.
- Evaluación (la pantalla 6 del alcance; se llama así porque "Resultados" es el grupo del menú):
  - Totales y tablas de duras y blandas.
  - Las excluidas aparte, con la nota.
  - Violaciones por regla con filtros de regla y grupo. El clic abre el grupo en Horarios con la clase seleccionada.
- Ejecutar:
  - Validación previa: `requisitosParaCorrer` (`src/lib/proyecto.ts`: qué falta para poder correr, como "No hay materias: agrégalas en Mapa curricular.", grupos, asignaciones, salones físicos, días y horas), `revisarIds`, `revisarAsignaciones` y `validarFactibilidad`, más la tabla de disponibilidad por grupo (horas de clase, con los subgrupos con profesor por separado). Los errores desactivan Correr; con el horario publicado salen 16 errores por los laboratorios dados con el grupo entero en grupos que no caben en ninguna sala de cómputo (941, 952 y 972).
  - Parámetros: tipo, población, generaciones y semilla se editan y se guardan en `configuracion.algoritmo`; los demás solo se muestran.
  - Worker (`src/worker/algoritmo.worker.ts`):
    - Corre `crearCorrida` una generación por paso y cede el turno con `setTimeout` cada ~50 ms para atender Cancelar; cuesta cerca de 9%. Con `MessageChannel`, en Node, los temporizadores se quedaban sin turno.
    - Manda el progreso cada ~100 ms, solo con las generaciones en que mejora el mejor.
  - Dos gráficas de Recharts, la mejor en duras y en blandas por generación, en escalones. Van separadas para no usar doble eje.
  - Al terminar, el horario pasa al store (origen `corrida`). Si el proyecto cambió durante la corrida, no se aplica.
- Pruebas:
  - `npm run humo` (`scripts/humo-interfaz.ts`) renderiza la App con el SSR de Vite para los dos ejemplos, en cada pantalla, vista y panel, y revisa textos clave. No revisa el aspecto: eso se ve con `npm run dev`. En el servidor, Zustand usa el estado inicial del store; el script le copia el actual antes de cada render.
  - El Worker compilado se probó en Node con un `self` simulado: corrida completa y cancelación.
  - `src/lib/pincel.test.ts` (`npm test`): pinceles, exclusión, Borrar, orden y duplicados, columna, fila y rectángulo en cualquier dirección y recortado al horario; `violacionesDelProfesor` sobre `prueba-util.ts` (las dos reglas, suma igual al desglose, sin mezclar profesores, reglas excluidas) y `disponibilidadModificada`.
  - El humo incluye Profesores: los dos ejemplos, y con el horario de una corrida corta, una casilla No disponible bajo una clase (aviso, Ir a Ejecutar y "(modificado)"), `maxHorasDia: 1` (línea del máximo), la edición desactivada con la corrida en curso y la marca que desaparece al recargar el ejemplo. El arrastre se revisa a mano con `npm run dev`.
  - `src/lib/asignaciones.test.ts` (`npm test`): `puedeImpartir` (ausente, incluida, no incluida y lista vacía), `revisarAsignaciones` (también con lista vacía y una asignación, que da error), `profesoresPara`, `materiasAsignadas`, `cambiarProfesorAsignacion` (A, B y fijas; sin `claseSinAsignacion`; no muta), `violacionesProfesorDeClases` (un choque creado por el cambio aparece; los de otras clases no), `soloFijas`, `filasDelGrupo` y `asignacionesModificadas`. `pincel.test.ts` prueba que `materias` cuenta como cambio.
  - El humo incluye Grupos y asignaciones: los dos ejemplos (con el publicado, sin marcas por "sin profesor"); con el horario de una corrida corta, un profesor con `materias: []` (error en Ejecutar, Correr desactivado, fila en rojo, interruptor apagado y "(modificado)"), un cambio de profesor que crea un choque (aviso, Ir a Ejecutar, "(modificado)", Horarios por grupo y por profesor y el JSON de Guardar con el profesor nuevo) y la nota cuando las clases del choque son fijas.
  - El cambio no altera al algoritmo: la demo (`npm run correr -- datos/sintetico.json --semilla 6`, parámetros por defecto) da el mismo resultado antes y después (etiqueta `antes-de-asignaciones`).
  - `fijas.test.ts` (`npm test`): `fijarClases`, `clasesDelGrupo`, `avisoAlDesfijar` y su texto en los cuatro casos, la virtual desfijada con 2 h de `fueraDeHorario`, `desfijadasFueraDeHorario` (aparece al desfijar y se va al volver a fijar o al ejecutar; una virtual dentro del horario no cuenta), y dos corridas cortas: con las clases del 931 fijas y `respetarFijas`, la segunda corrida las deja con el mismo día, hora, duración y salón (y no agrega clases al 931); con la virtual desfijada, sus 2 h quedan en salones físicos de 7 a 21. El humo revisa los botones por grupo, el conteo, la nota, que ver el 931 o seleccionar la virtual fija no avise nada, el aviso de Detalles tras desfijar y el de una sola vez de "Desfijar todas" (renderizados con sus props), el aviso de desfijada y fuera del horario (en la vista por grupo y por salón, y que se va al volver a fijarla y al ejecutar), el candado, "(modificado)" por fijas, el JSON y los botones desactivados con la corrida.
  - `grupos.test.ts` (`npm test`): orden de las claves, `claveBase`, `siguienteClave` (con y sin base libre), `semestresDisponibles`, `turnoDeRestriccion`, `crearGrupo` (931-2 en orden, asignaciones iguales a las del generador, subgrupos por capacidad, grupo que no cabe, Actividades ISyTE para 931-2 y 951), una corrida corta con 931-2 que cubre sus horas, la restricción vacía (no aplica en `evaluar` ni en `validarFactibilidad`; un grupo nuevo vuelve a entrar a la de su turno; una vacía sin `turno` no recibe grupos) y `quitarGrupo` sin referencias. Materias por grupo (también en `grupos.test.ts`): quitar Metodología del 931 (lista, asignaciones y clases, fija incluida; conteos; no muta; sin `claseSinAsignacion`), agregarla al 932 (HC y HT sin profesor, sin duplicar, ids desconocidos ignorados), un laboratorio de 3.º en el 952 con los subgrupos de `subgruposNecesarios`, `materiasParaAgregar`, `materiasFaltantes`, `etiquetasMateria`, `crearGrupo` con una materia desmarcada (y sin ninguna) y una corrida corta con el 931 sin Metodología; en `materias.test.ts`, que editar horas, nombre o proyector no la regresa y que moverla de semestre y de regreso, o volverla optativa y obligatoria, sí. El humo de materias por grupo: el aviso "No lleva" en el 932 (y no en el 931), la confirmación de quitar Metodología del 931 en el panel (2 asignaciones, sus clases, 1 fija), que desaparece de la tabla, de Horarios y del JSON, "(modificado)", el formulario para agregar con su semestre primero y la optativa marcada, la optativa en la tabla ("optativa", "de 5.º", sin profesor), crear 931-2 desmarcando Metodología y lo desactivado con la corrida. El humo crea 931-2 (formulario con la clave, orden en la lista, "(modificado)", sin profesor en Ejecutar), cambia los alumnos del 931 (aviso de subgrupos), confirma y quita el 931 (fija incluida) y revisa la edición desactivada con la corrida.
  - `salones.test.ts` y `subgrupos.test.ts` (`npm test`): `validarCapacidad`, `cambiarSalon` (quita `capacidadPorConfirmar`), restablecer, agregar, el aviso del salón, `salonesAlternativos` (capacidad, equipo, ocupado, choque, restricción por salón, fuera de horario solo virtuales y elecciones previas), elecciones iniciales e inválidas, `quitarSalon` (sin referencias; restricción vacía que no aplica a nadie), `diferenciasSubgrupos`, `diferenciasNuevas` y `recalcularSubgrupos` (fija afectada sin tocar). La prueba del sintético con E45-LAB ISYTE en 20 calcula con `salonCumple` las asignaciones que esperan `salonQueCumpla`, no las escribe a mano. El humo cubre Salones con los dos ejemplos (sin aviso de subgrupos al abrir), la capacidad bajada (aviso de capacidad, de subgrupos, error en Ejecutar, "(modificado)", JSON), el recálculo, agregar, quitar con una fija reubicada y la edición desactivada con la corrida.
  - `profesores.test.ts` (`npm test`): `siguienteIdProfesor` (huecos, P99, ids que no son P##), `agregarProfesor` (valores por defecto, no muta), `resumenQuitarProfesor`, `quitarProfesor` (asignaciones y clases, fijas incluidas, sin profesor; el JSON ya no lo nombra; lista de restricción vacía conservada; sin `claseSinAsignacion`) y `vecinoAlQuitar`. El humo agrega P19 al sintético ("(modificado)" y su título), renderiza la confirmación con el conteo, quita un profesor (Grupos lo muestra "Sin profesor.") y revisa los botones desactivados con la corrida y Agregar con el horario publicado.
  - `cambios.test.ts`, `listas.test.ts`, `ids.test.ts` y `archivo.test.ts` (`npm test`): qué cuenta para "(modificado)" (y qué no: el orden, las clases no fijas, el profesor de una fija), la búsqueda por id, `validarIdNuevo` y `revisarIds`, y la copia al abrir de `abrirRespaldo` según el origen. `vitest.config.ts` tiene el alias `@/` para cargar `archivo.ts` y los stores.
  - El humo revisa el buscador de Profesores y Grupos, y un respaldo del sintético con un profesor editado: "(modificado)", su título y Restablecer activo.
  - Nombres, carrera y periodo: `profesores.test.ts` (`nombreProfesor`, `cambiarNombreProfesor`, `conNombresDeProfesor` con P1 contra P10 e ids raros), `listas.test.ts` (búsqueda por nombre), `proyecto.test.ts` (`cambiarDatosProyecto` y su validación) y `cambios.test.ts` (nombre, carrera y periodo cuentan como cambio). El humo pone nombre a un profesor y lo busca en el título, la lista, el campo, Horarios (tarjeta, Detalles y vista por profesor), el error de Grupos y la validación de Ejecutar, con "(modificado)", Restablecer activo y el JSON; renderiza el editor de carrera y periodo (también vacío), la barra con los datos nuevos y los controles desactivados con la corrida.
  - Proyecto nuevo y Limpiar horario: `proyecto.test.ts` (las dos plantillas, la lista vacía con su turno y un grupo nuevo que entra solo a la suya, `requisitosParaCorrer` y `limpiarHorario`) y `archivo.test.ts` (el respaldo de un proyecto nuevo guarda su base y los cambios sin guardar, también después de una corrida; un ejemplo no guarda copia). El humo renderiza cada pantalla y cada vista de Horarios con un proyecto en blanco (mensajes de "no hay…", requisitos en Ejecutar y Correr desactivado), crea el 931 en la plantilla (entra a Actividades ISyTE y marca "(modificado)"), recarga su respaldo, renderiza el formulario con y sin el aviso, limpia el horario (confirmación con el conteo, solo fijas en el JSON y el botón desactivado después) y revisa Nuevo proyecto y Limpiar horario desactivados con la corrida.
  - Mapa curricular: `materias.test.ts` (id generado, validación, agregar a 931 y 932 sin tocar otros semestres, subgrupos por capacidad, optativa o semestre sin grupos, quitar con fijas y `Profesor.materias` vacía con el aviso, renombrar que conserva id, asignaciones, clases y `Profesor.materias`, horas de 0 a más, a 0 y otro número, HL de 2 a 0 y HT de 2 a 3 en la misma edición (las clases borradas y las reprogramadas se cuentan por separado), fijas que exceden, optativa en las dos direcciones, materias agregadas a mano y una corrida corta que cubre la materia nueva) y `cambios.test.ts` (las materias cuentan como cambio). El humo renderiza el mapa con los dos ejemplos y en blanco, el formulario (id generado y fijo), la confirmación, agregar (Grupos la muestra sin profesor), renombrar, quitar con la fija contada, "(modificado)", el JSON y los botones desactivados con la corrida.
  - Mover materias y semestres: `materias.test.ts` (mover del 6.º al 7.º: sale de 961 y entra a 972; `siguienteSemestre` y `puedeQuitarSemestre`; quitar un semestre sin grupos; intercambiar vecinas con la restricción por semestre intacta y el texto por grupo; llevar la columna 4.º a la posición del 7.º; optativas y materias agregadas a mano; una columna vacía que se mueve).  El humo: flechas (la primera no va a la izquierda), "Quitar semestre" desactivado con grupos, el 9.º vacío (se quita, no marca "(modificado)" y desactiva Agregar semestre), mover una materia con el selector de semestre del panel (la confirmación sale ahí y la materia entra a 972) y soltando una tarjeta, reordenar 3.º y 4.º (931 recibe las del 4.º y conserva su semestre), "(modificado)" y todo desactivado y sin arrastre con la corrida, con el selector del panel dentro del `fieldset` desactivado.
  - Formularios en el panel: `panel-mapa.test.ts` (`npm test`): `borradorCambiado`, `datosDeBorrador`, abrir otra tarjeta con y sin cambios, Cancelar, Descartar, Guardar desde el aviso (también con confirmación de por medio), guardar sin efecto y con efecto, borrador inválido, agregar que deja abierta la nueva, quitar que cierra, desmarcar optativa, mover por arrastre y `recargar`. El humo revisa que las tarjetas ya no tengan lápiz, basura ni "Mover a", el panel vacío, la tarjeta resaltada, el formulario vacío con el semestre de la columna, las confirmaciones debajo del formulario, el aviso de cambios sin guardar con sus tres botones y lo que hace cada uno, y, en Grupos y Salones, que el formulario y la confirmación salen en el panel (y no en el centro), que al crear o agregar queda seleccionado, que el panel se cierra y el `fieldset` desactivado con la corrida.
  - Restricciones: `restricciones.test.ts` (`npm test`): validación (también sin grupos), `datosDeBorrador`, atajos y `turnoComun`, el borrador de Actividades ISyTE (casilla marcada por la deducción), el turno guardado con la casilla, `null` sin ella y quitado con turnos distintos, un grupo nuevo matutino que entra solo (y no con `null`), editar a grupos elegidos (la aptitud bloquea solo a esos) y a todos (el 932 queda bloqueado el jueves de 10 a 11), guardar sin cambios que no escribe ni marca "(modificado)", `clasificar` y `textoAplicaA`, agregar con id único, que bloquee a todos en la aptitud, y editar y quitar (las de solo lectura no se tocan). `grupos.test.ts`: `turnoDeRestriccion` con `null`, y con `null` un grupo nuevo del mismo turno no entra y quitar un grupo lo conserva. `cambios.test.ts`: sin campo contra `null` es cambio. `proyecto.test.ts`: las restricciones de las dos plantillas y un grupo nuevo de cualquier turno bloqueado el jueves de 10 a 11. El humo renderiza Restricciones con los dos ejemplos y en blanco; en el sintético, el jueves de 10 a 11 con el patrón claro y su `title`, la hora universitaria con el normal y la leyenda; abre Actividades ISyTE matutina (grupos elegidos, casilla automática marcada, sin "Aplicar a todos"), la guarda sin cambios (sin "(modificado)") y luego como Todos los grupos (patrón normal, el 932 bloqueado en Horarios, "(modificado)" y el JSON sin turno); agrega una con el atajo Vespertinos (JSON con su turno, Horarios del 982 y no del 931), la edita con la casilla apagada (`null`) y la quita; muestra una por profesores de solo lectura, revisa lo desactivado con la corrida y que Salones ya no muestre la capacidad por confirmar.
  - Acomodar a mano: `colocar.test.ts` (`npm test`): bloques por asignar después de Limpiar horario (todas las horas salvo la fija, partición preferida, A y B) y a medio cubrir, `delaVista`, `elegirSalon` (el libre más justo, HC en aula aunque la sala de cómputo sea más justa, cómputo si no hay aula libre, ocupado con aviso, ninguno que cumpla, sin salones), colocar (id, profesor, salón, no muta), mover (conserva el salón libre, elige otro, aviso, vista por salón), regresar, cambiar salón, `salonesParaClase`, la vista previa (un bloque de 2 h donde el grupo ya tiene clase da `choque`, mover encima de otra clase del mismo profesor da `choque` y con otro profesor `ok`, `fuera` al final del día, la hora universitaria) y una corrida corta con `respetarFijas` que deja igual lo colocado a mano (también medio taller) y cubre el resto. El humo, en modo de clic: el conteo y "Ver todos", colocar (barra, bloque marcado, casillas `ok` y `choque`, la clase fija con su profesor, "(modificado)", Detalles y el JSON), clic en casilla vacía, mover con "Mover", mover en la vista por salón, cambiar el salón, regresar con "Quitar del horario" y lo desactivado con la corrida. El arrastre se revisa a mano con `npm run dev`.
- Configuración → Preferencias (diciembre de 2026; `src/pantallas/Configuracion.tsx`, lógica en `src/lib/preferencias.ts`, store `usePreferencias` en `src/store/preferencias.ts`):
  - Son del navegador, no del proyecto: se guardan en localStorage con la clave `crono:preferencias` (aparte de `crono:respaldo`, con try/catch), no marcan "(modificado)" y no las cambian Cargar ejemplo, Abrir ni Nuevo proyecto.
  - Tema: Claro (por defecto), Oscuro o "Igual que el sistema" (`prefers-color-scheme`, y cambia si el sistema cambia). `iniciarPreferencias` (en `main.tsx`) pone la clase `.dark` al `<html>` y el color de `theme-color`. Un script en línea en `index.html` pone `.dark` antes de pintar, para que no parpadee.
  - "Fijar lo que acomodo a mano" (activado por defecto): activado, colocar, mover y cambiar salón dejan la clase fija, como antes. Apagado, no cambian si la clase era fija o no, y una clase colocada desde por asignar queda no fija (`colocarBloque`, `moverClase`, `cambiarSalonClase` y `aplicarMovimiento` reciben `fijar`). Apagado, Configuración y Horarios muestran `ADVERTENCIA_SIN_FIJAR`: "Al volver a ejecutar, el algoritmo reacomoda desde cero todo lo que no esté fijo, incluido lo que muevas a mano. Fija lo que quieras conservar."
- Modo oscuro (diciembre de 2026): los tokens de shadcn de `index.css` ya traían su versión `.dark`; además, `color-scheme` sigue al tema.
  - Tarjetas de clase (`colorMateria` y `AZUL_CLASE` en `src/lib/colores.ts`): cada color es `light-dark(claro, oscuro)`, con fondo oscuro del mismo tono y texto claro.
  - Rayados de restricciones, "ocupado" y "prefiere no" con `light-dark()`. Vista previa verde y roja, borde de choque y etiqueta de subgrupo con variantes `dark:`.
  - Los textos ámbar, verde y esmeralda llevan su `dark:text-*-400`.
  - Gráficas de convergencia con colores según el tema.
  - Logo de la barra: el ícono `apple-touch-icon.png` (el mismo del favicon) y "CRONO" en texto, azul marino en claro y blanco en oscuro (`dark:`).
- Pruebas de Preferencias, modo oscuro y tarjetas: `preferencias.test.ts` (valores por defecto, ida y vuelta, JSON inválido, almacenamiento que lanza, `esOscuro`, `aplicarTema` y que cargar no las cambia), `vista.test.ts` (tarjeta con solo el nombre y el `title` con el id, en las vistas por grupo, salón y profesor), `colocar.test.ts` (con `fijar` apagado) y `profesores.test.ts` (`nombreCortoProfesor`). El humo revisa:
  - Configuración en los dos ejemplos;
  - la tarjeta de P03 con nombre en las vistas por grupo y por salón;
  - que las preferencias no marcan "(modificado)" y no cambian al cargar un ejemplo;
  - la advertencia y la nota en Horarios con el interruptor apagado, y que colocar deja la clase no fija;
  - el logo oscuro y el script de `index.html` con `localStorage` y `matchMedia` simulados (oscuro, sistema oscuro y claro, sin preferencia y preferencia inválida).
- Íconos de ayuda (diciembre de 2026; `src/componentes/Ayuda.tsx`): las notas que explican cómo funciona algo ya no van como párrafos grises, sino en `<Ayuda texto="…" />`, un ícono ⓘ (`Info` de lucide) junto a su título o campo.
  - Es el Tooltip de shadcn (Radix), sin dependencias nuevas: se abre con el mouse, con el foco del teclado (Escape lo cierra) y con un toque en pantallas táctiles (tocar otra vez o fuera lo cierra). Es un `button type="button"` con `aria-label="Ayuda: <texto>"`, y nunca va dentro de un `<label>` ni de otro botón.
  - Van en `<Ayuda>`: Preferencias, "Igual que el sistema" y "Fijar lo que acomodo a mano" (el texto cambia con el interruptor) en Configuración; el nombre del profesor (el campo dice solo "Opcional") y los pinceles de Profesores y Salones; Computadoras, Virtual y el formulario Agregar salón; el encabezado Profesor y los formularios Nuevo grupo y Agregar materias de Grupos; el título del Mapa curricular y las casillas Cómputo, Proyector y Optativa; "La semana con todas las restricciones"; Fijar y Desfijar todas, por asignar (dice fijo o no fijo según la preferencia), Mover y Quitar del horario y Fijar o Desfijar de una clase en Horarios; "Se guardan en el proyecto" de Parámetros y "Disponibilidad por grupo" en Ejecutar; "Haz clic en un caso…" en Evaluación; y cada opción de "Empezar con" en Nuevo proyecto.
  - Se quedan visibles los avisos, estados y acciones en curso: la advertencia con fijar apagado, "No lleva: …", "desfijada y fuera del horario", "Hay cambios sin guardar", los avisos de disponibilidad, capacidad o choques, "Mientras corre el algoritmo…", "Haz clic en una casilla de la cuadrícula para moverla", los valores de los parámetros, los estados vacíos y las confirmaciones.
  - Placeholders revisados: solo se cortaba "sin límite" en la capacidad de un salón virtual (el campo pasó de `w-24` a `w-28`) y el de Nombre del profesor (ahora "Opcional").
  - Humo: `debeTenerAyuda` busca el texto en el `aria-label` de un ícono y comprueba que no esté visible fuera de él (el tooltip cerrado no se renderiza). Los componentes sueltos se renderizan con `aislado`, que agrega el `TooltipProvider`.
- Etiqueta `entrega-2026-2`: la versión entregada el 3 de diciembre de 2026 (commit `670f1ff`). Lo posterior no cambia `src/algoritmo/` ni `datos/`: `git diff --stat entrega-2026-2 -- src/algoritmo datos` queda vacío, y la demo con semilla 6 sigue en 0 duras y 465 blandas.

## 7. Experimentos para el artículo

- Horario real (reconstruido de los horarios de muestra) contra horario generado, con la misma función de aptitud (`npm run evaluar -- datos/horario-real.json`). Con la interpretación de los subgrupos de la sección 8 cubre todas sus horas, así que ya no se excluye `horasSinCubrir`; las reglas de profesor no aplican porque no tiene profesores. Resultado actual: 128 h duras (capacidad 100, computadoras 28) y 1161 de blandas (bloque largo 550, fuera de turno 270, HC o HT en sala de cómputo 88, cambio de salón 70, misma materia 55, horario parejo 51, laboratorio antes que la clase 45, hueco 20, fragmentación 12). Con las blandas por perfil de alumno, 952 Administración de Sistemas Operativos L (A el viernes y B el miércoles) deja 2 h de hueco a una mitad y sube el horario parejo: antes eran 1135. Con los laboratorios de un solo subgrupo publicado contados como medio grupo eran 120 h duras (capacidad 92) y 1137 de blandas.
- AG puro contra memético: `npm run experimentos` (`scripts/experimentos.ts`).
  - Los dos con el mismo presupuesto por corrida y 10 semillas cada uno (1 a 10), sobre `datos/sintetico.json`. Generaciones y paro sin mejora quedan sin límite práctico: solo para el presupuesto. Los demás parámetros son los de `configuracion.algoritmo`.
  - Presupuesto por defecto: 900 000 evaluaciones de la aptitud por corrida (`--evaluaciones N`; `limiteEvaluaciones` en las opciones de la corrida). No depende de la carga del equipo: con el límite de 60 s, un día con el CPU ocupado (74%, VS Code) las corridas hicieron un tercio de las evaluaciones y los resultados no se podían comparar. `--tiempo S` queda como alternativa. El límite se revisa al terminar cada generación; el memético se pasa a lo más una generación (unas 18 000 evaluaciones, 2%) y el CSV guarda las evaluaciones reales.
  - Opciones: `--evaluaciones N` o `--tiempo S`, `--semillas N`, `--archivo`, `--real`, `--salida` (por defecto `resultados/experimentos`, ignorada por git) y `--analizar carpeta`, que no corre nada: lee `carpeta/corridas.csv` y vuelve a imprimir las corridas y la prueba de Welch.
  - Los CSV del último experimento se copian a mano a `docs/resultados/` (`corridas.csv`, `convergencia.csv` y `comparacion.csv`) para tenerlos versionados.
  - `corridas.csv`: una fila por corrida con duras, blandas, generaciones, evaluaciones, milisegundos, motivo de paro, generación, evaluaciones y milisegundos hasta llegar a 0 duras, la cantidad de cada regla y la penalización de cada blanda.
  - `convergencia.csv`: la mejor aptitud (duras y blandas) y el promedio de la población contra las evaluaciones y el tiempo; una fila en la primera generación, cada vez que mejora el mejor y en la última.
  - `comparacion.csv` y `mejor-horario.json`: el mejor horario de todas las corridas contra `datos/horario-real.json`, cada uno evaluado con su propio proyecto y sin las reglas de profesor (el real no tiene profesores).
  - Imprime la validación previa, una línea por corrida, el resumen por tipo (media ± desviación estándar), una prueba t de Welch sobre las blandas finales (memético contra genético, dos colas) y la comparación con el real.
  - Prueba de Welch (`scripts/estadistica.ts`, sin dependencias): t con varianzas distintas, grados de libertad de Welch–Satterthwaite y valor p con la beta incompleta regularizada. `scripts/estadistica.test.ts` la compara con valores de tablas de la t, la forma cerrada con 1 grado de libertad y el ejemplo clásico 1:5 contra 2, 4, …, 10 (t = −1.897, gl = 5.88, p = 0.108).
  - Resultados del 1 de diciembre de 2026 (último experimento): subgrupos fijos (la A de una materia puede ir con la B de otra), choque de profesor entre la A y la B del mismo laboratorio, blandas por perfil de alumno y subgrupos solo por capacidad (17 laboratorios; sintético regenerado). 10 semillas, 900 000 evaluaciones por corrida; media ± desviación estándar:

    | Tipo | Duras (h) | Blandas | Corridas con 0 duras | Evaluaciones | Generaciones | Hasta 0 duras |
    |---|---|---|---|---|---|---|
    | Memético | 0.0 ± 0.0 | 452.1 ± 43.3 (mejor: 397) | 10 de 10 | 909 603 ± 3 597 | 51 | 44 141 ± 12 339 evaluaciones, 3.4 ± 0.9 s (generación 0 a 2) |
    | Genético | 0.7 ± 0.8 | 722.3 ± 92.3 (mejor: 593) | 5 de 10 | 900 044 | 11 538 | 412 014 ± 273 797 evaluaciones, 29.6 ± 19.3 s (las 5 que llegaron) |

    - Con el mismo presupuesto, el memético llega a 0 duras en todas las corridas, en la generación 0 a 2, y con 37% menos penalización blanda; el AG puro llega en 5 de 10 y las demás se quedan con 1 a 2 h de choque. Cada corrida tarda cerca de 1 minuto con el equipo libre.
    - Prueba t de Welch sobre las blandas finales: t = −8.382, gl = 12.79, p = 1.5 × 10⁻⁶ (dos colas): la diferencia es significativa con α = 0.05. Ojo al citarla: 5 de las 10 corridas del genético terminaron con duras, así que sus blandas son de horarios con choques. Aun las 5 sin duras (593 a 897) quedan por encima del peor memético (520).
    - **Fuera de turno ya no domina.** Con los subgrupos fijos, la A y la B toman laboratorios de materias distintas a la misma hora, así que cada grupo ocupa menos horas distintas (941: 33, 952: 36, 972: 36, contra 41, 52 y 46 con la regla conservadora). Quedan fuera por fuerza solo 2 (952) + 5 (961) + 2 (972) = 9 h, es decir, 90 de penalización mínima (antes 43 h). El memético deja 17.3 h de fuera de turno (14 a 20; antes 48.0) y el genético 25.6.
    - Laboratorios emparejados con otra materia: en el mejor horario (memético, semilla 6), los 17 laboratorios divididos tienen al menos un bloque a la misma hora que el otro subgrupo de otra materia (941: 4, 952: 8, 972: 5), con 32 h en que la A y la B están en laboratorios distintos. En las corridas sueltas con `npm run correr` (40 generaciones, semillas 1 a 3): 16, 16 y 15 de 17.
    - Cambio respecto al experimento anterior (regla conservadora): blandas del memético de 788.0 ± 37.9 a 452.1 ± 43.3 (−43%); el genético, de 2.6 ± 0.8 h duras y 0 de 10 sin choques a 0.7 ± 0.8 y 5 de 10. Medido por perfil, el hueco del memético es 4.1 h y el horario parejo 27.0.
    - Datos en `docs/resultados/` (hasta un experimento anterior no se versionaban: la regla `resultados/` del `.gitignore` también ignoraba `docs/resultados/`; ahora es `/resultados/`).
    - Experimentos anteriores (no comparables con los actuales):
      - Regla conservadora y subgrupos solo por capacidad: memético 788.0 ± 37.9 blandas (10 de 10 con 0 duras) contra genético 866.1 ± 48.1 (0 de 10), Welch p = 0.0009; fuera de turno de 48.0 h, con 43 h forzosas.
      - Regla conservadora con los subgrupos del horario publicado (25): memético 930.0 ± 24.6 contra genético 972.4 ± 64.3 (0 de 10), p = 0.076.
      - Antes del choque de profesor entre la A y la B (el profesor daba los dos a la vez): memético 459.3 ± 41.3 contra genético 712.4 ± 108.3 (1 de 10), y con 60 s por corrida, 446.9 ± 46.2 contra 643.8 ± 86.8 (0 de 10).
  - Mejor horario (memético, semilla 6) contra el real, sin reglas de profesor: duras 0 contra 128 h (capacidad 100 y computadoras 28 en el real); blandas 397 contra 1161.
    - El generado es mejor en: bloques de más de 2 h (0 contra 550), fuera de turno (140 contra 270), HC o HT en sala de cómputo (7 contra 88), misma materia (20 contra 55), fragmentación (0 contra 12) y cambio de salón (68 contra 70).
    - Es peor en: laboratorio antes que la clase (69 contra 45), horario parejo (63 contra 51) y huecos (30 contra 20).
    - Ojo: el real se evalúa con sus propias asignaciones (solo 952 Administración de Sistemas Operativos L en subgrupos) y da los laboratorios con el grupo entero aunque no quepa: por eso tiene 128 h duras. El generado divide 17 laboratorios por capacidad, cada uno dado dos veces por su profesor.
- Sensibilidad a población y mutación.
- Opcional: salones fijos contra salones libres; reprogramación ante la baja de un profesor.

## 8. Archivos de datos

- `datos/isyte-2026-2.json`: instancia base con forma de `Proyecto`. La genera `npm run importar:real` (`scripts/importar-horario-real.ts`) a partir de `datos/horarios-reales.csv`. El mismo script crea `datos/horario-real.json`.
  - Contenido:
    - Los 7 grupos, con turno por clave. `materias` sale del horario real de cada grupo.
    - Las 45 materias reales, cada una definida una sola vez. Los ids van en slug (p. ej. `base-datos`); se conservó el id anterior de las que se llaman igual que en el mapa (p. ej. `lenguajes-poo`). El semestre es el del grupo que la cursa. `requiereComputo` vale verdadero si HL > 0.
    - 115 asignaciones con `profesor: null`, una por componente con horas.
    - Los 11 salones permitidos (catálogo `CATALOGO_SALONES` del script) y 4 restricciones.
    - En `horario`, solo la clase fija en salón virtual (931 Metodología T, lunes de 21 a 23).
    - Sin profesores.
  - Las horas de cada componente son las publicadas. Si un componente se publicó en subgrupos, son las horas de un subgrupo. El script se detiene si una materia tiene horas distintas en dos grupos o en sus dos subgrupos: no promedia. Hoy no hay ninguna.
  - Corrección: el bloque de 3 h de Redes de Computadoras (941, lunes de 8 a 11) estaba transcrito como C y era el taller. Se cambió a T en el CSV. Redes queda con HC 2 y HT 3, como en el mapa.
  - **Interpretación de los subgrupos del horario publicado** (la confirmó un alumno de la carrera, diciembre de 2026):
    - Un componente con un solo subgrupo publicado ("Grupo 1" o solo "Grupo 2") es en realidad el grupo completo: la administración consiguió un salón o agregó sillas. Se importa sin marca de subgrupo. Son 10: los 4 laboratorios de 931 y los 4 de 932 (Lenguaje C, Organización de Computadoras, Programación Estructurada y Estadística Avanzada) y 3 de 941 (Paradigmas de la Programación, Lenguajes POO y Análisis de Tecnologías Emergentes).
    - Solo es división real cuando aparecen los dos subgrupos: 952 Administración de Sistemas Operativos L (A el viernes de 14 a 16 en E34-SALA A, B el miércoles de 12 a 14 en E40-DIBA).
    - **931 Programación Estructurada L** aparece con Grupo 1 (E40-DIBA) y Grupo 2 (E40-DIBB) el miércoles de 9 a 11, pero fue una sola clase combinada del grupo completo: es un error de redacción del horario publicado. Se importa como una sola clase en E40-DIBA (`CLASES_COMBINADAS` en el script). El CSV se deja igual que la imagen.
    - Antes se suponía que todo componente marcado "Grupo 1" o "Grupo 2" iba en 2 subgrupos aunque solo se publicara uno, y que faltaban 20 horas-salón de subgrupos sin publicar.
  - Subgrupos de la instancia: solo por capacidad (`subgruposNecesarios`), 17 componentes, todos HL. Ningún HC o HT se divide, porque E45-301 (42) cabe a cualquier grupo.
    - 941 (18 por subgrupo): sus 4 laboratorios (Paradigmas de la Programación, Estructuras de Datos, Lenguajes POO y Análisis de Tecnologías Emergentes).
    - 952 (19 por subgrupo): sus 8 laboratorios.
    - 972 (19 por subgrupo): sus 5 laboratorios.
    - 931 y 932 (25 alumnos), 961 y 982 (26) no se dividen: sus laboratorios caben enteros solo en E45-LAB ISYTE (26), que concentra 38 de sus 70 h: los 8 laboratorios de 931 y 932 y los 10 de 961 y 982.
    - Antes eran 25 (931 y 932 llevaban 4 cada uno por el horario publicado).
  - Al terminar, el script imprime:
    - Por grupo: horas por alumno (el componente en subgrupos cuenta una vez), horas-salón (cuenta dos veces), horas-salón publicadas y la diferencia.
    - Las marcas de subgrupo del horario publicado que se importan como grupo completo, con el motivo, y los componentes que siguen divididos en el publicado.
    - Los componentes en subgrupos por grupo en la instancia (solo por capacidad).
    - Una revisión de capacidad, que es condición necesaria y no suficiente:
      - que cada bloque tenga al menos un salón que cumpla;
      - que, por cada umbral de alumnos, las horas-salón de los bloques de ese tamaño o más no pasen de las horas libres de los salones donde caben. Se revisa aparte para HL con cómputo y para todos los bloques.
    - Los salones que son la única opción de algún componente.
  - Resultado actual: 259 horas-salón (antes 275) y todos los umbrales alcanzan. El más justo son los bloques de 36 a 38 alumnos (HC y HT de 941, 952 y 972): 71 horas-salón que solo caben en E45-301 y E45-201 (140 h).
  - Salones (lista oficial de la facultad; todos con proyector):
    - Aulas, sin computadoras: `E45-301` (42), `E1-101` (25) y `E45-201` (40, `capacidadPorConfirmar`). La lista oficial dice "Aula 201 Posgrado, 21 sillas", pero el horario real la usa para grupos de 38.
    - Cómputo: `E45-LAB ISYTE` (26), `E40-DIBA` (22), `E40-DIBB` (22), `E45-LR` (20), `E40-DIBC` (20), `E34-SALA A` (18) y `E34-SALAE` (14).
    - `Virtual`: `virtual: true`, capacidad 0 (se ignora), sin computadoras y con proyector (ver reglas en la sección 4).
  - Salones quitados por no aparecer en el horario real de ISyTE: `E45-Telemática` y `Sala D`. Antes ya se había unido `E45-ISyTE` con `E45-LAB ISYTE` y quitado `E40-Sala C`, que es E40-DIBC.
  - Restricciones (catálogo del script), todas obligatorias:
    - Hora universitaria: jueves de 11 a 12 y de 16 a 17, para todos.
    - `actividades-isyte-matutino`: jueves de 10 a 11, para 931, 941 y 961.
    - `actividades-isyte-vespertino`: jueves de 16 a 17, para 932, 952, 972 y 982. Coincide con la hora universitaria.
    - La Hora ISyTE real es jueves de 10 a 11 para todos los grupos. La vespertina fue un supuesto equivocado que se conserva en estos archivos para reproducir los resultados del reporte (sección 3).
- `datos/sintetico.json`: lo genera `npm run generar:sintetico` (`scripts/generar-sintetico.ts`) a partir del archivo base, con semilla fija 20262; cada corrida produce el mismo archivo.
  - 18 profesores (P01 a P18), con los perfiles que definió el equipo:
    - 4 de tiempo completo: lunes a viernes de 7 a 21, con 2 o 3 bloques ocupados de 2 a 4 h.
    - 7 de asignatura vespertinos, con trabajo externo en la mañana: de 14 a 21.
    - 4 de asignatura matutinos: de 7 a 14.
    - 3 con poca disponibilidad: 2 o 3 días, de 6 a 8 h en total, con un bloque continuo por día.
    - Cerca de 60% tiene de 1 a 4 horas "prefiere no", y cerca de 35% (salvo los de poca disponibilidad) tiene `maxHorasDia` entre 4 y 6.
  - Una asignación por cada componente HC, HL y HT con horas de cada materia en `grupo.materias`. Topes de cada profesor:
    - Como máximo 8 materias, contadas como pares grupo + materia.
    - Como máximo 60% de sus horas disponibles en total.
    - Como máximo 60% de sus horas disponibles en la franja del turno del grupo (matutino de 7 a 14, vespertino de 14 a 21).
  - La carga se reparte en proporción a la disponibilidad. La clase y el taller casi siempre van con el mismo profesor; el laboratorio, a veces con otro.
  - Al terminar, el script imprime las horas requeridas contra las disponibles, en total y por turno, y la carga de cada profesor.
  - Los subgrupos salen solo de la regla de capacidad (`subgruposNecesarios`), igual que en la instancia. Para la carga del profesor, el componente en subgrupos cuenta doble.
  - Conserva las clases fijas de la instancia y les pone el profesor asignado a su componente.
  - Un componente cubierto por completo con clases fijas que empiezan a las 14 o después se da solo a un profesor vespertino, y sus horas cuentan en la franja vespertina. Así la clase virtual del 931 (lunes de 21 a 23) queda con P02, que es vespertino.
  - Con las materias reales: 259 horas requeridas contra 528 disponibles (49%). Matutino: 108 contra 240 (45%). Vespertino: 151 contra 328 (46%).
  - **Revisión por grupo** (la misma `revisarDisponibilidadGrupos` de la validación previa). Los topes de carga son por profesor y no garantizan que cada grupo quepa: en la primera versión, los 6 profesores del 952 eran vespertinos y le daban 36 h por alumno en 34 casillas (de 14 a 21, menos el jueves de 16 a 17), así que había al menos 2 h de choque de grupo, que es justo lo que encontró el memético en 3 semillas. El 941 tenía un aviso: 29 h en 33 casillas con P03, P05, P11 y P12 (margen de 14%).
    - Mientras un grupo tenga error o aviso, el generador reasigna lo que deje al grupo con más margen (y solo si mejora su margen actual, para no dar vueltas entre opciones iguales):
      1. Mueve una materia (o un componente suelto) del subconjunto más justo a otro profesor con carga libre, de tiempo completo si se puede.
      2. Si nadie tiene carga libre, intercambia un componente del grupo con uno de otro grupo.
      3. Si tampoco, hace una cadena: el componente pasa a un profesor de tiempo completo fuera del subconjunto, y ese profesor cede uno de sus componentes de otro grupo a cualquier profesor con espacio.
      - Nadie pasa de sus topes, no se mueven componentes con clases fijas y ningún otro grupo tocado puede quedar con error o aviso. Tope de 40 reasignaciones.
    - Con los subgrupos fijos hacen falta 2 reasignaciones (952 Base de Datos HC de P14 a P10 y 972 Emprendimiento y Negocios de Software HC de P18 a P16, los dos a profesores de tiempo completo). Con la regla conservadora eran 13; con los subgrupos del horario publicado, 19; antes de contar los subgrupos por separado, 6. La lista la imprime `npm run generar:sintetico`.
    - Resultado: los 7 grupos sin error ni aviso. Horas que ocupa cada grupo: 931: 29, 932: 28, 941: 33, 952: 36, 961: 38, 972: 36, 982: 23 (con la regla conservadora, 941, 952 y 972 ocupaban 41, 52 y 46). Los más justos: 972 (28 h en 34 casillas con P02, P04, P07, P09, P15, P17 y P18; 21%) y 952 (30 h en 37 con P01, P02, P04, P09, P14, P15, P17 y P18; 23%).
    - Revisión por profesor (`revisarDisponibilidadProfesores`): todos con margen; el script se detiene si alguno queda con error o aviso. Los topes de carga ya contaban los subgrupos por separado, así que esa parte no cambió.
    - El script imprime las reasignaciones y una tabla por grupo: nivel, horas de clase, subconjunto más justo, sus horas, casillas y margen.
- `datos/horario-real.json`: la misma instancia que `isyte-2026-2.json`, pero con las 126 clases publicadas en `horario` (las 127 del CSV, con la clase combinada de 931 Programación Estructurada L como una sola), sin profesor. Sirve para evaluar el horario real con la misma función de aptitud; las reglas de profesor se saltan porque `profesor` es `null`.
  - Solo la clase en salón virtual es fija; las demás tienen `fija: false`.
  - Sus asignaciones siguen la estructura publicada, con la interpretación de arriba: `subgrupos: 2` solo en 952 Administración de Sistemas Operativos L, el único con los dos subgrupos publicados. Los demás van enteros, como se dieron, para que la aptitud marque como violación de capacidad o equipo lo que de verdad pasó (por ejemplo, laboratorios de 952 con 38 alumnos en E45-201).
  - Cubre todas sus horas: `horasSinCubrir` vale 0, así que ya no se excluye al evaluarlo (antes marcaba 20 horas de subgrupos que se creían sin publicar).
- `datos/horarios-reales.csv`: transcripción a mano de los horarios reales de 2026-2. Las imágenes de origen están en `docs/horarios-reales/`, que está en `.gitignore` y no se sube.
  - Columnas: `grupo, materia, componente, dia, inicio, fin, salon, subgrupo`.
  - `componente` es la letra C, T o L del nombre; `dia` usa las claves del modelo; `inicio` y `fin` son horas de 24 h, con `fin` exclusiva.
  - `subgrupo` vale 1 o 2 cuando el bloque dice "Grupo 1" o "Grupo 2", y queda vacío si no.
  - No incluye profesores ni "Actividades ISyTE".
  - Nombres normalizados con mayúsculas y acentos; se corrigió "Onnovadoras" → "Innovadoras".
  - 127 bloques: 931: 19, 932: 17, 941: 18, 952: 21, 961: 21, 972: 19, 982: 12.
  - Observaciones del horario real:
    - Las materias reales no coinciden con el mapa curricular de `docs/mapa-curricular.md`, por ejemplo "Lenguaje C", "Paradigmas de la Programación", "Java Programming Language Workshop" o "Cómputo Bioinspirado". Parece un plan distinto u optativas.
    - Las horas por componente también difieren del mapa.
    - 931 tiene Metodología de la Investigación T el lunes de 21 a 23 en "Virtual", fuera del horario de 7 a 21.
    - Varios laboratorios de 952 se dan en un aula (E45-201).
    - Hay bloques de 3 h seguidas: 941 Redes T, 961 Análisis y Diseño L y Cómputo Bioinspirado L, y 982 Laboratorio de Usabilidad C, que suma 3 h en dos bloques seguidos.
    - 10 laboratorios tienen un solo subgrupo ("Grupo 1" o "Grupo 2"). Según un alumno de la carrera, son el grupo completo (ver la interpretación arriba).
    - Horas fuera de lo común, que se tomaron tal como están publicadas: Taller de Sistema Operativo Unix (931 y 932) tiene 4 h de taller. Redes de Computadoras (941) parecía tener 5 h de clase, pero el bloque de 3 h era el taller (ver la corrección arriba).
    - Hay laboratorios publicados sin subgrupos en grupos que no caben enteros en ninguna sala de cómputo (26 lugares la más grande): 941 Estructuras de Datos (36 alumnos), los de 952 salvo Administración de Sistemas Operativos (38) y todos los de 972 (38). La instancia los divide por capacidad.
    - Hay bloques publicados en salones donde el grupo no cabe según la lista oficial, por ejemplo 941 (36 alumnos) en E40-DIBC (20).
- `datos/ejemplo-mini.json`: proyecto mínimo y válido para explicar el formato en una diapositiva, no para pruebas.
  - Contiene: 1 grupo (931), 2 materias (una solo HC y otra HC + HL), 2 profesores, un aula y una sala de cómputo, la hora universitaria y 3 clases resueltas, una de ellas fija.
  - `scripts/ejemplo-mini.test.ts` (`npm test`, con Vitest) lo compara contra un literal con `satisfies Proyecto`. Un JSON importado pierde los tipos literales, así que no se puede comprobar directamente con `satisfies`.
  - La prueba también verifica que el horario cubra las horas de cada asignación.
- Pruebas: `npm test` corre Vitest con `scripts/pruebas.ts`. Ese script lo arranca desde la carpeta del proyecto con la unidad en mayúscula, porque en Windows, si la terminal abre `c:\...`, Vitest carga dos copias de sí mismo y no encuentra las pruebas. Configuración en `vitest.config.ts`, sin los plugins de React y Tailwind.
- `scripts/modelo.test.ts` (también con `npm test`) prueba las funciones puras del modelo: `particiones` y `particion`, `salonCumple` (HC y HT caben en sala de cómputo; solo HL la exige), `subgruposNecesarios` y los pesos por defecto de las reglas nuevas.

## 9. Pendientes

- Por confirmar con la coordinación:
  - **Crítico: capacidad de `E45-201`.** Se usa 40 (por confirmar). Si fueran las 21 sillas de la lista oficial, la instancia no tendría solución. Los HC y HT de 941, 952 y 972 (36 a 38 alumnos) suman 71 horas-salón, y solo E45-301 (70 h a la semana) podría recibirlos.
  - Última hora de clase (20:00 o 21:00).
  - Si en ISyTE los subgrupos también son mitades fijas del grupo, es decir, si la A de una materia y la B de otra pueden ir a la misma hora. La aptitud supone que sí (subgrupos fijos, sección 4): es un supuesto respaldado por horarios publicados de otras carreras de FIAD, donde el Grupo 1 toma el laboratorio de una materia mientras el Grupo 2 toma el de otra, con otro profesor y en otro salón. Si la coordinación dijera que no, habría que volver a la regla conservadora, y con ella el fuera de turno forzoso del sintético sube de 9 a 43 h (sección 7).
- Resueltos:
  - Horarios de los subgrupos de laboratorio que no aparecían en las imágenes: un solo subgrupo publicado es el grupo completo (sección 8).
- Por decidir con el equipo:
  - Revisar contra el PDF la lista de lo que se tomó de Jat y Yang (2008) (sección 5). El PDF va en `docs/` (los `docs/*.pdf` están en `.gitignore`); al 1 de diciembre de 2026 todavía no estaba ahí.
