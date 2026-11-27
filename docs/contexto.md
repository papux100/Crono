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

Espacios de ISyTE: E45-Telemática, E40-Sala C, E45-201, E45-301, E45-ISyTE. Salas de cómputo compartidas con otras facultades: A (23 equipos), B (23), C (21), D (22), E (18). La capacidad real de las aulas está por confirmar.

Las materias salen del mapa curricular: cada una tiene horas de clase (HC), laboratorio (HL) y taller (HT) por semana. Cada componente es un bloque que se programa por separado y puede tener profesor distinto.

## 3. Reglas

Duras (si se violan, el horario no es válido):
- Horario de 7:00 a 21:00 (transporte urbano). Días y horas configurables.
- Restricciones obligatorias (hora universitaria los jueves; horario exacto por confirmar).
- Todas las horas HC, HL y HT del mapa curricular se cubren en la semana.
- Un profesor, un grupo o un salón no tienen dos sesiones a la misma hora.
- El profesor solo da clase en su disponibilidad.
- Capacidad del salón mayor o igual a alumnos del grupo.
- El salón tiene el equipo requerido (computadoras para laboratorios; proyector).
- No usar horas ocupadas por otros programas en salones compartidos.

Blandas (se penalizan; pesos de ejemplo, ajustables en la interfaz):
- Bloque de más de 2 horas seguidas de una materia: 50. Reparto preferido: 3 h en 2 + 1, 5 h en 2 + 3.
- Hueco en el horario del grupo (se prefieren horas corridas): 10.
- Hora marcada por el profesor como "prefiere no": 5.
- Restricción preferente ocupada (hora ISyTE como comodín): 5.
- Laboratorio antes que la clase en la semana: 3.
- Cambio de edificio entre clases seguidas: por definir.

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
  salones:       { id, edificio, tipo: "aula" | "computo" | "proyectos", capacidad, computadoras: boolean, proyector: boolean, ocupado: Casilla[] }[]
  restricciones: { id, nombre, dias, desde, hasta, tipo: "obligatoria" | "preferente",
                   aplicaA: { tipo: "todos" | "semestres" | "grupos" | "profesores" | "salones", ids? } }[]
  horario:       { id, grupo, materia, componente, subgrupo?: 1 | 2, profesor, salon, dia, hora, duracion, fija: boolean }[]
}
Casilla = [Dia, hora]   // casillas de 1 hora
Dia = "lun" | "mar" | "mie" | "jue" | "vie" | "sab"
Pesos = { bloqueLargo, hueco, prefiereNo, restriccionPreferente, laboratorioAntesDeClase, cambioEdificio }
ParametrosAlgoritmo = { tipo: "memetico" | "genetico", poblacion, generaciones, cruza, mutacion,
                        busquedaLocal, paroSinMejora, semilla: number | null, respetarFijas: boolean }
```

Decisiones tomadas (noviembre de 2026):
- Horas en formato de 24 h. `horaFin` y `restricciones.hasta` son exclusivas: con 21 la última clase termina a las 21:00.
- `aplicaA` con `tipo: "todos"` no lleva `ids`; en los demás tipos `ids` es obligatorio (números para semestres, ids de texto para lo demás).
- En `horario`, `profesor` puede ser `null` (igual que en `asignaciones`); `salon` es obligatorio. `hora` es la hora de inicio y `duracion` está en horas.
- Pesos, formato de exportación y parámetros del algoritmo viven dentro de `configuracion`, para que se guarden en el JSON del proyecto.
- Valores por defecto (`PESOS_POR_DEFECTO`, `ALGORITMO_POR_DEFECTO` y `proyectoVacio()` en `src/modelo/index.ts`):
  - Pesos: bloqueLargo 50, hueco 10, prefiereNo 5, restriccionPreferente 5, laboratorioAntesDeClase 3, cambioEdificio 0 (por definir; 0 lo desactiva).
  - Algoritmo: memético, población 80, 300 generaciones, cruza 0.8, mutación 0.15, búsqueda local en 25% de los hijos, paro tras 50 generaciones sin mejora, semilla aleatoria (`null`), respetar fijas.
  - Configuración: lunes a viernes, 7 a 21, periodo 2026-2, ISyTE, exportación xlsx.
- `tipo: "genetico"` es el AG puro (sin búsqueda local) para el experimento AG contra memético. La semilla fija permite repetir corridas en los experimentos.
- **Subgrupos de laboratorio:** en lugar de poner dos alumnos por equipo, una asignación HL puede tener `subgrupos: 2`.
  - Cada subgrupo es un bloque aparte, con la mitad de los alumnos redondeada hacia arriba (`alumnosPorBloque`), y en `horario` se marca con `subgrupo: 1 | 2`.
  - Los dos subgrupos pueden ir a la misma hora en salas distintas o a horas distintas.
  - Reglas de choque para la aptitud:
    - Dos subgrupos distintos del mismo grupo a la misma hora no chocan entre sí, pero cada uno sí choca con cualquier otra clase del grupo.
    - El profesor puede estar en los dos subgrupos del mismo laboratorio a la vez sin que cuente como choque.
- **Turnos:** salen de la clave del grupo (`turnoPorClave`): tercer dígito 1 = matutino, 2 = vespertino. 931, 941 y 961 son matutinos; 932, 952, 972 y 982 son vespertinos. Sigue por confirmar si el turno es obligatorio o preferente.
- **Materias por grupo:** `grupo.materias` se precarga del mapa curricular según el semestre (`materiasDelSemestre`, que excluye optativas). Se puede editar para agregar optativas (`optativa: true`; su `semestre` es el sugerido) o materias de otros semestres. Las asignaciones salen de `grupo.materias`, no del semestre.
- Estado: store de Zustand `useProyecto` en `src/store/proyecto.ts` (`cargarProyecto`, `actualizar`, `nuevoProyecto`).
- Stack instalado: Vite 8, React 19, TypeScript 7, Tailwind v4, shadcn/ui (estilo new-york, base radix, alias `@/` → `src/`).

## 5. Algoritmo memético

Base de inspiración (citar en el artículo qué se tomó de cada uno):
- Jat y Yang (2008), algoritmo memético para el UCTP: artículo base. Leerlo y anotar qué representación, operadores y búsquedas locales se tomaron.
- Lewis (2008); Burke y Petrovic (2002): restricciones duras y blandas, evaluación por penalización.
- Müller, Rudová y Barták (2005): reprogramación con perturbación mínima (clases fijas, modo reparar).
- De Werra (1985): colocar primero lo más restringido.

Diseño propuesto (pendiente de confirmar con el equipo):
- Representación: cada gen es un bloque (grupo, materia, componente, profesor ya asignados) con día, hora de inicio y salón por decidir.
- Población inicial: colocar primero los bloques más restringidos (laboratorios, profesores con poca disponibilidad), con algo de azar.
- Aptitud jerárquica: primero número de violaciones duras; en empate, penalización blanda ponderada.
- Selección por torneo; cruza por grupo (el hijo hereda el horario completo de cada grupo de uno de los padres); mutación: mover un bloque o intercambiar dos.
- Búsqueda local en 20 a 30% de los hijos: mover bloques con choque a lugares libres, aceptar solo si mejora (primera mejora, intentos limitados). Lamarckiana: el hijo mejorado reemplaza al original.
- Elitismo; paro por generaciones o sin mejora en N generaciones.
- Parámetros iniciales: población 50 a 100, 200 a 500 generaciones, cruza 0.8, mutación 0.1 a 0.2.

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

- Horario real (reconstruido de los horarios de muestra) contra horario generado, con la misma función de aptitud.
- AG puro contra memético: generaciones hasta cero choques y penalización final, varias corridas.
- Sensibilidad a población y mutación.
- Opcional: salones fijos contra salones libres; reprogramación ante la baja de un profesor.

## 8. Archivos de datos

- `datos/isyte-2026-2.json`: instancia base con forma de `Proyecto`. Tiene los 7 grupos (con turno por clave y `materias` precargadas del mapa), las 34 materias de `docs/mapa-curricular.md` (ids en slug, p. ej. `bases-datos`), los salones y 3 restricciones. Profesores, asignaciones y horario quedan vacíos.
  - Salones: `E45-201` y `E45-301` son tipo `aula`; `E45-Telemática` y `E45-ISyTE` son tipo `proyectos`. Todos tienen proyector y ninguno computadoras.
  - **Capacidad 40 en las aulas y salas de proyectos: valor provisional, por confirmar con la coordinación.**
  - Salas de cómputo: `E40-DIBA` (23), `E40-DIBB` (23) y `E40-DIBC` (21), que son las salas A, B y C, más `Sala D` (22). Todas son tipo `computo`, con computadoras y proyector, y su capacidad es el número de equipos. Se eliminó `E40-Sala C`, que era la misma sala que E40-DIBC.
  - Restricciones:
    - Hora universitaria: jueves de 11 a 12 y de 16 a 17, obligatoria, para todos.
    - Actividades ISyTE: jueves de 10 a 11, obligatoria, para los grupos matutinos 931, 941 y 961 (`aplicaA` por grupos).
- `datos/sintetico.json`: lo genera `npm run generar:sintetico` (`scripts/generar-sintetico.ts`) a partir del archivo base, con semilla fija 20262; cada corrida produce el mismo archivo.
  - 15 profesores (P01 a P15): 4 matutinos (ocupados de 14 a 21), 4 vespertinos (ocupados de 7 a 14) y 7 mixtos (bloques sueltos de 2 a 4 h y a veces un día completo). Tienen de 0 a 5 casillas "prefiere no", sobre todo a primera y última hora, y cerca de 40% tienen `maxHorasDia` entre 4 y 6. Estos perfiles son provisionales y se reemplazarán por los que defina el equipo.
  - Una asignación por cada componente HC, HL y HT con horas de cada materia en `grupo.materias` (93 en total). Cada profesor tiene como máximo 8 materias, contadas como pares grupo + materia, y como máximo la mitad de sus horas disponibles. La clase y el taller casi siempre van con el mismo profesor; el laboratorio, a veces con otro.
  - Un HL lleva `subgrupos: 2` si el grupo tiene más alumnos que la sala de cómputo más grande (23). Con los datos actuales eso aplica a todos los grupos, incluso a los de 25 y 26. Para la carga del profesor, el laboratorio en subgrupos cuenta doble.

## 9. Pendientes

- Datos que faltan del equipo:
  - `datos/horarios-reales.csv` (horario real sin profesores): con él se regenera `datos/isyte-2026-2.json` con las materias, componentes y horas reales de cada grupo, y se crea `datos/horario-real.json`.
  - Perfiles de profesores para el generador.
  - Contenido de `datos/ejemplo-mini.json`.
  - Tipo de los salones nuevos `E45-LAB ISYTE`, `E45-LR`, `E34-SALAE`, `E34-SALA A` y `E1-101` (capacidad por confirmar). Aún no están en los datos.
- Por confirmar con la coordinación:
  - Capacidad real de cada salón (las aulas usan 40 como valor provisional).
  - Si la `Sala D` (22 equipos) sigue disponible para ISyTE.
  - Última hora de clase (20:00 o 21:00).
  - Turno: obligatorio o preferente.
