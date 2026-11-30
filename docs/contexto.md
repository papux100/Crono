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
  - Actividades ISyTE: jueves de 10 a 11 para los matutinos y de 16 a 17 para los vespertinos. La vespertina coincide con la hora universitaria de 16 a 17.
- Todas las horas HC, HL y HT de cada materia se cubren en la semana: las duraciones de los bloques del componente suman sus horas, con cualquier número de bloques. Si el componente está en subgrupos, se programan los dos subgrupos.
- Un profesor, un grupo o un salón no tienen dos sesiones a la misma hora (con las excepciones de subgrupos y salón virtual de la sección 4).
- El profesor solo da clase en su disponibilidad y no pasa de su `maxHorasDia` (horas distintas del día; A y B a la vez cuentan una vez).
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
- Hueco: 10 por cada hora vacía. Se mide por grupo y día, sobre la unión de todos sus bloques (incluidos los dos subgrupos): horas sin clase entre la primera y la última. No cuentan las horas bloqueadas por una restricción obligatoria que aplica al grupo (a todos, por semestre o por grupo), como la hora universitaria o Actividades ISyTE; las restricciones de profesor o de salón y las preferentes sí cuentan como hueco. En el horario real, los 10 huecos que se medían antes caían todos en esas horas del jueves.
- Fuera de turno: 10 por cada hora de la unión de los bloques del grupo fuera de la franja de su turno (`FRANJAS_TURNO`: matutino de 7 a 14, vespertino de 14 a 21).
- Misma materia el mismo día: 5 por cada hora que pase de 2 horas de una materia en el día, por grupo, sumando todos sus componentes. Ejemplos: C de 1 h + T de 1 h no se penaliza; C de 2 h + L de 2 h cobra 2 horas (10).
- Cambio de salón entre clases seguidas del grupo: 2 por cada par de bloques seguidos con salón distinto.
- Hora marcada por el profesor como "prefiere no": 5.
- Restricción preferente ocupada (hora ISyTE como comodín): 5.
- Laboratorio antes que la clase en la semana: 3.
- Cambio de edificio entre clases seguidas: por definir (0 lo desactiva).
- HC o HT en sala de cómputo: 1 por cada hora del bloque en un salón con computadoras. Está permitido, pero ocupa una sala que hace falta para los laboratorios.
- Fragmentación: 3 por cada bloque de más respecto a la partición preferida, por componente y subgrupo. Ejemplo: 4 h en 2 + 1 + 1 cuesta 3.
- Horario parejo: 3 por cada hora de diferencia entre la entrada más temprana y la más tardía del grupo en la semana, y lo mismo para la salida. La entrada y la salida de cada día salen de la unión de sus bloques (incluidos los subgrupos); los días sin clase no cuentan. Ejemplo: entradas a las 7, 8 y 10, y salidas a las 12, 13 y 13 cuestan 3 × (3 + 1) = 12.

Cómo se miden por alumno y los bloques virtuales:
- Bloque largo, misma materia el mismo día, laboratorio antes que la clase y cambio de salón se miden por alumno: solo cuentan los bloques con alumnos en común. Los dos subgrupos de un componente no comparten alumnos.
  - Bloque largo, misma materia y laboratorio antes que la clase: si la materia tiene bloques en subgrupos (ese día, o en la semana para laboratorio antes que la clase), se cuenta aparte para el subgrupo A (bloques del grupo completo + bloques A) y para el B, y se suman. Ejemplos: C de 2 h + L A de 1 h + L B de 1 h cobra 1 hora por A y 1 por B (10); si los laboratorios A y B van los dos antes de la clase, cuesta 6. Un laboratorio A seguido del B no forma racha.
  - Cambio de salón: una clase del grupo seguida de los dos subgrupos en otras salas cuenta dos cambios.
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
  profesores:    { id, nombre?, maxHorasDia?, ocupado: Casilla[], prefiereNo: Casilla[] }[]
  salones:       { id, edificio, tipo: "aula" | "computo" | "proyectos", capacidad, capacidadPorConfirmar?, computadoras: boolean,
                   proyector: boolean, ocupado: Casilla[], virtual? }[]
  restricciones: { id, nombre, dias, desde, hasta, tipo: "obligatoria" | "preferente",
                   aplicaA: { tipo: "todos" | "semestres" | "grupos" | "profesores" | "salones", ids? } }[]
  horario:       { id, grupo, materia, componente, subgrupo?: 1 | 2, profesor, salon, dia, hora, duracion, fija: boolean }[]
}
Casilla = [Dia, hora]   // casillas de 1 hora
Dia = "lun" | "mar" | "mie" | "jue" | "vie" | "sab"
Pesos = { bloqueLargo, hueco, prefiereNo, restriccionPreferente, laboratorioAntesDeClase, cambioEdificio,
          fueraDeTurno, mismaMateriaMismoDia, cambioSalon, salaComputoSinLaboratorio, fragmentacion,
          horarioParejo }
ParametrosAlgoritmo = { tipo: "memetico" | "genetico", poblacion, generaciones, cruza, mutacion,
                        busquedaLocal, paroSinMejora, semilla: number | null, respetarFijas: boolean }
```

Decisiones tomadas (noviembre de 2026):
- Horas en formato de 24 h. `horaFin` y `restricciones.hasta` son exclusivas: con 21 la última clase termina a las 21:00.
- `aplicaA` con `tipo: "todos"` no lleva `ids`; en los demás tipos `ids` es obligatorio (números para semestres, ids de texto para lo demás).
- En `horario`, `profesor` puede ser `null` (igual que en `asignaciones`); `salon` es obligatorio. `hora` es la hora de inicio y `duracion` está en horas.
- Pesos, formato de exportación y parámetros del algoritmo viven dentro de `configuracion`, para que se guarden en el JSON del proyecto.
- Valores por defecto (`PESOS_POR_DEFECTO`, `ALGORITMO_POR_DEFECTO` y `proyectoVacio()` en `src/modelo/index.ts`):
  - Pesos: bloqueLargo 50, hueco 10, prefiereNo 5, restriccionPreferente 5, laboratorioAntesDeClase 3, cambioEdificio 0 (por definir; 0 lo desactiva), fueraDeTurno 10, mismaMateriaMismoDia 5, cambioSalon 2, salaComputoSinLaboratorio 1, fragmentacion 3, horarioParejo 3.
  - Algoritmo: memético, población 80, 300 generaciones, cruza 0.8, mutación 0.15, búsqueda local en 25% de los hijos, paro tras 50 generaciones sin mejora, semilla aleatoria (`null`), respetar fijas.
  - Configuración: lunes a viernes, 7 a 21, periodo 2026-2, ISyTE, exportación xlsx.
- `tipo: "genetico"` es el AG puro (sin búsqueda local) para el experimento AG contra memético. La semilla fija permite repetir corridas en los experimentos.
- **Cómputo:** `requiereComputo` aplica solo al componente HL. En las materias reales vale `hl > 0`: 31 de 45. HC y HT nunca piden computadoras, pero pueden ir en una sala de cómputo donde quepan; cada hora así se penaliza con `salaComputoSinLaboratorio`.
- **Subgrupos:** cualquier asignación puede tener `subgrupos: 2` (subgrupos A y B, guardados como 1 y 2), aunque casi siempre es un HL.
  - Cada subgrupo es un bloque aparte, con la mitad de los alumnos redondeada hacia arriba (`alumnosPorBloque`), y en `horario` se marca con `subgrupo: 1 | 2`.
  - Los dos subgrupos siempre se programan, a la misma hora en salones distintos o en momentos distintos de la semana.
  - Reglas de choque para la aptitud:
    - Dos subgrupos distintos del mismo grupo a la misma hora no chocan entre sí, pero ninguna otra clase del grupo puede encimarse con ninguno de los dos.
    - El profesor puede estar en los dos subgrupos a la vez sin que cuente como choque.
  - **Regla automática** (`subgruposNecesarios`): si el grupo completo no cabe en ningún salón permitido (no virtual) que cumpla los requisitos del componente (`salonCumple`), ese componente se divide en 2. Si ni la mitad cabe, la instancia no tiene solución por capacidad.
  - En la instancia, un componente va en subgrupos si el horario real lo marca con "Grupo 1" o "Grupo 2", o si lo exige la regla automática.
- **Salón virtual:** un salón con `virtual: true` representa una clase en línea. Reglas para la aptitud:
  - No tiene límite de capacidad (se ignora `capacidad`) y no genera choques de salón.
  - Los choques de grupo y de profesor sí cuentan.
  - Una clase `fija` en salón virtual no cuenta como fuera de horario aunque pase de `horaInicio`–`horaFin`. Tampoco se revisa la disponibilidad del profesor en las horas fuera de ese rango, porque `ocupado` solo cubre las horas configuradas.
  - Sus bloques no participan en huecos, fuera de turno ni cambio de salón.
  - El algoritmo no coloca clases nuevas en salones virtuales: solo se usan para clases fijas.
  - Tiene `proyector: true` para cumplir el requisito de las materias (en línea se comparte la pantalla).
- **Turnos:** salen de la clave del grupo (`turnoPorClave`): tercer dígito 1 = matutino, 2 = vespertino. 931, 941 y 961 son matutinos; 932, 952, 972 y 982 son vespertinos. El turno es blando: cada hora fuera de la franja (`FRANJAS_TURNO`) se penaliza con `fueraDeTurno`.
- **Materias por grupo:** en un proyecto nuevo, `grupo.materias` se precarga de las materias del semestre (`materiasDelSemestre`, que excluye optativas). Se puede editar para agregar optativas (`optativa: true`; su `semestre` es el sugerido) o materias de otros semestres. Las asignaciones salen de `grupo.materias`, no del semestre. En la instancia 2026-2, `grupo.materias` sale del horario real de cada grupo (por ejemplo, 932 no lleva Metodología de la Investigación).
- Estado: store de Zustand `useProyecto` en `src/store/proyecto.ts` (`cargarProyecto`, `actualizar`, `nuevoProyecto`).
- Stack instalado: Vite 8, React 19, TypeScript 7, Tailwind v4, shadcn/ui (estilo new-york, base radix, alias `@/` → `src/`).

## 5. Algoritmo memético

Base de inspiración (citar en el artículo qué se tomó de cada uno):
- Jat y Yang (2008), algoritmo memético para el UCTP: artículo base. Leerlo y anotar qué representación, operadores y búsquedas locales se tomaron.
- Lewis (2008); Burke y Petrovic (2002): restricciones duras y blandas, evaluación por penalización.
- Müller, Rudová y Barták (2005): reprogramación con perturbación mínima (clases fijas, modo reparar).
- De Werra (1985): colocar primero lo más restringido.

Diseño propuesto (pendiente de confirmar con el equipo):
- Representación: cada gen es un bloque (grupo, materia, componente, profesor ya asignados) con día, hora de inicio y salón por decidir. En la primera versión, los bloques de cada componente salen de la partición preferida (`particion`); después se agregan los movimientos de partir y unir.
- Población inicial: colocar primero los bloques más restringidos (laboratorios, profesores con poca disponibilidad), con algo de azar.
- Aptitud jerárquica: primero número de violaciones duras; en empate, penalización blanda ponderada.
- Selección por torneo; cruza por grupo (el hijo hereda el horario completo de cada grupo de uno de los padres); mutación: mover un bloque o intercambiar dos.
- Búsqueda local en 20 a 30% de los hijos: mover bloques con choque a lugares libres, aceptar solo si mejora (primera mejora, intentos limitados). Lamarckiana: el hijo mejorado reemplaza al original.
- Elitismo; paro por generaciones o sin mejora en N generaciones.
- Parámetros iniciales: población 50 a 100, 200 a 500 generaciones, cruza 0.8, mutación 0.1 a 0.2.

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

1. Mapa curricular: columnas por semestre, tarjetas de materia con HC, HL, HT y requisitos; agregar y quitar semestres y materias.
2. Grupos y asignaciones: tabla de grupos; para el grupo seleccionado, tabla materia, componente, horas y profesor (select). Marca componentes sin profesor.
3. Restricciones: lista con nombre, cuándo, tipo y a quién aplica; vista previa semanal. Se dibujan en todas las cuadrículas y solo se quitan desde aquí.
4. Profesores: lista + cuadrícula con pincel "No disponible" (rojo) y "Prefiere no" (ámbar); clases asignadas en azul; resumen de horas.
5. Salones: lista + cuadrícula de ocupación por otros programas (rojo); capacidad, tipo, edificio, computadoras y proyector.
6. Configuración: días activos, hora inicial y final (7 a 21 por defecto), periodo, formato de exportación.
7. Horarios: por grupo, profesor o salón. Edición manual: elegir materia en el panel, arrastrar en la cuadrícula para cubrir horas, Supr o Retroceso borra. Choques marcados en vivo; clases colocadas a mano quedan fijas.
8. Vista general: por día, columnas = salones y filas = horas (nada se encima); opción de semana completa.
9. Ejecutar: guardar y validar (errores bloquean, avisos no), progreso con generación y mejor aptitud, cancelar, resultado con las penalizaciones principales.

Colores de la cuadrícula: blanco disponible, rojo no disponible u ocupado, ámbar prefiere no, gris rayado restricción, azul clase, borde rojo choque, ícono de alfiler para clase fija.

## 7. Experimentos para el artículo

- Horario real (reconstruido de los horarios de muestra) contra horario generado, con la misma función de aptitud. El horario real se compara sin `horasSinCubrir` (`npm run evaluar -- datos/horario-real.json --excluir horasSinCubrir`): esas 20 horas vienen de subgrupos que no se publicaron, no de errores del horario. Resultado actual: 120 h duras (capacidad 92, computadoras 28) y 1137 de blandas (bloque largo 550, fuera de turno 270, HC o HT en sala de cómputo 88, cambio de salón 72, misma materia 55, laboratorio antes que la clase 45, horario parejo 45, fragmentación 12).
- AG puro contra memético: generaciones hasta cero choques y penalización final, varias corridas.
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
  - Las horas de cada componente son las publicadas. Si un componente está en subgrupos, son las horas de un subgrupo. El script se detiene si una materia tiene horas distintas en dos grupos o en sus dos subgrupos: no promedia. Hoy no hay ninguna.
  - Corrección: el bloque de 3 h de Redes de Computadoras (941, lunes de 8 a 11) estaba transcrito como C y era el taller. Se cambió a T en el CSV. Redes queda con HC 2 y HT 3, como en el mapa.
  - Subgrupos: 25 componentes, todos HL. Ningún HC o HT se divide, porque E45-301 (42) cabe a cualquier grupo.
    - 931 y 932 (13 por subgrupo): 4 cada uno, por el horario publicado (Lenguaje C, Organización de Computadoras, Programación Estructurada, Estadística Avanzada).
    - 941 (18 por subgrupo): Paradigmas de la Programación, Lenguajes POO y Análisis de Tecnologías Emergentes, por publicado y capacidad; Estructuras de Datos, por capacidad.
    - 952 (19 por subgrupo): los 8 laboratorios. Administración de Sistemas Operativos, por publicado y capacidad; los demás, por capacidad.
    - 972 (19 por subgrupo): los 5 laboratorios, por capacidad.
    - 961 y 982 (26 alumnos) no se dividen: caben enteros solo en E45-LAB ISYTE (26), que concentra 22 h de laboratorio de esos dos grupos.
  - Al terminar, el script imprime:
    - Por grupo: horas por alumno (el componente en subgrupos cuenta una vez), horas-salón (cuenta dos veces), horas-salón publicadas y la diferencia.
    - Los componentes en subgrupos por grupo, con el motivo: publicado, capacidad o ambos.
    - Una revisión de capacidad, que es condición necesaria y no suficiente:
      - que cada bloque tenga al menos un salón que cumpla;
      - que, por cada umbral de alumnos, las horas-salón de los bloques de ese tamaño o más no pasen de las horas libres de los salones donde caben. Se revisa aparte para HL con cómputo y para todos los bloques.
    - Los salones que son la única opción de algún componente.
  - Resultado actual: 275 horas-salón y todos los umbrales alcanzan. El más justo son los bloques de 36 a 38 alumnos (HC y HT de 941, 952 y 972): 71 horas-salón que solo caben en E45-301 y E45-201 (140 h).
  - Salones (lista oficial de la facultad; todos con proyector):
    - Aulas, sin computadoras: `E45-301` (42), `E1-101` (25) y `E45-201` (40, `capacidadPorConfirmar`). La lista oficial dice "Aula 201 Posgrado, 21 sillas", pero el horario real la usa para grupos de 38.
    - Cómputo: `E45-LAB ISYTE` (26), `E40-DIBA` (22), `E40-DIBB` (22), `E45-LR` (20), `E40-DIBC` (20), `E34-SALA A` (18) y `E34-SALAE` (14).
    - `Virtual`: `virtual: true`, capacidad 0 (se ignora), sin computadoras y con proyector (ver reglas en la sección 4).
  - Salones quitados por no aparecer en el horario real de ISyTE: `E45-Telemática` y `Sala D`. Antes ya se había unido `E45-ISyTE` con `E45-LAB ISYTE` y quitado `E40-Sala C`, que es E40-DIBC.
  - Restricciones (catálogo del script), todas obligatorias:
    - Hora universitaria: jueves de 11 a 12 y de 16 a 17, para todos.
    - `actividades-isyte-matutino`: jueves de 10 a 11, para 931, 941 y 961.
    - `actividades-isyte-vespertino`: jueves de 16 a 17, para 932, 952, 972 y 982. Coincide con la hora universitaria.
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
  - Los subgrupos salen de las asignaciones de la instancia. Si la instancia no trae asignación para un componente, se aplica la regla automática (`subgruposNecesarios`). Para la carga del profesor, el componente en subgrupos cuenta doble.
  - Conserva las clases fijas de la instancia y les pone el profesor asignado a su componente.
  - Un componente cubierto por completo con clases fijas que empiezan a las 14 o después se da solo a un profesor vespertino, y sus horas cuentan en la franja vespertina. Así la clase virtual del 931 (lunes de 21 a 23) queda con P02, que es vespertino.
  - Con las materias reales: 275 horas requeridas contra 528 disponibles (52%). Matutino: 116 contra 240 (48%). Vespertino: 159 contra 328 (48%).
- `datos/horario-real.json`: la misma instancia que `isyte-2026-2.json`, pero con las 127 clases publicadas en `horario`, sin profesor. Sirve para evaluar el horario real con la misma función de aptitud; las reglas de profesor se saltan porque `profesor` es `null`.
  - Solo la clase en salón virtual es fija; las demás tienen `fija: false`.
  - Sus asignaciones siguen la estructura publicada: `subgrupos: 2` solo en los 12 laboratorios que el CSV marca con "Grupo 1" o "Grupo 2". Los 13 que la instancia divide solo por capacidad van enteros, como se dieron, para que la aptitud marque como violación de capacidad o equipo lo que de verdad pasó (por ejemplo, laboratorios de 952 con 38 alumnos en E45-201).
  - **Los subgrupos están incompletos.** Solo se guarda lo que aparece publicado. De los 12 laboratorios con `subgrupos: 2`, 10 tienen un solo subgrupo publicado. En total faltan 20 horas-salón: 931: 6, 932: 8 y 941: 6. Al evaluarlo, la regla de cubrir todas las horas marcará esos subgrupos faltantes.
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
    - Muchos laboratorios tienen un solo subgrupo transcrito. El otro subgrupo no aparece en la imagen del grupo.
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
  - Horarios de los subgrupos de laboratorio que no aparecen en las imágenes, para completar `datos/horario-real.json`.
  - Última hora de clase (20:00 o 21:00).
