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

Las materias son las del horario real de 2026-2 (`datos/horarios-reales.csv`), no las del mapa curricular, porque no coinciden. `docs/mapa-curricular.md` queda solo como referencia. Cada materia tiene horas de clase (HC), laboratorio (HL) y taller (HT) por semana. Cada componente es un bloque que se programa por separado y puede tener profesor distinto.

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
- **Salón virtual:** un salón con `virtual: true` representa una clase en línea. Reglas para la aptitud:
  - No tiene límite de capacidad (se ignora `capacidad`) y no genera choques de salón.
  - Los choques de grupo y de profesor sí cuentan.
  - Una clase `fija` en salón virtual no cuenta como fuera de horario aunque pase de `horaInicio`–`horaFin`. Tampoco se revisa la disponibilidad del profesor en las horas fuera de ese rango, porque `ocupado` solo cubre las horas configuradas.
  - El algoritmo no coloca clases nuevas en salones virtuales: solo se usan para clases fijas.
  - Tiene `proyector: true` para cumplir el requisito de las materias (en línea se comparte la pantalla).
- **Turnos:** salen de la clave del grupo (`turnoPorClave`): tercer dígito 1 = matutino, 2 = vespertino. 931, 941 y 961 son matutinos; 932, 952, 972 y 982 son vespertinos. Sigue por confirmar si el turno es obligatorio o preferente.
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

- `datos/isyte-2026-2.json`: instancia base con forma de `Proyecto`. La genera `npm run importar:real` (`scripts/importar-horario-real.ts`) a partir de `datos/horarios-reales.csv`. El mismo script crea `datos/horario-real.json`.
  - Contenido:
    - Los 7 grupos, con turno por clave. `materias` sale del horario real de cada grupo.
    - Las 45 materias reales, cada una definida una sola vez. Los ids van en slug (p. ej. `base-datos`); se conservó el id anterior de las que se llaman igual que en el mapa (p. ej. `lenguajes-poo`). El semestre es el del grupo que la cursa. `requiereComputo` vale verdadero si HL > 0.
    - 114 asignaciones con `profesor: null`, una por componente con horas.
    - Los salones, incluido `Virtual`, y 3 restricciones.
    - En `horario`, solo la clase fija en salón virtual (931 Metodología T, lunes de 21 a 23).
    - Sin profesores.
  - Las horas de cada componente son las publicadas. Si un laboratorio está en subgrupos, son las horas de un subgrupo. El script se detiene si una materia tiene horas distintas en dos grupos o en sus dos subgrupos: no promedia. Hoy no hay ninguna.
  - Todo laboratorio con "Grupo 1" o "Grupo 2" en el horario real lleva `subgrupos: 2`, aunque solo aparezca un subgrupo: 12 laboratorios, 4 de 931, 4 de 932, 3 de 941 y 1 de 952.
  - Al terminar, el script imprime por grupo:
    - Horas por alumno: lo que cursa un alumno; el laboratorio en subgrupos cuenta una vez.
    - Horas-salón: lo que ocupa el grupo en salones; el laboratorio en subgrupos cuenta dos veces.
    - Horas-salón publicadas y las que faltan por publicar.
  - Salón `Virtual`: `virtual: true`, capacidad 0 (se ignora), sin computadoras y con proyector (ver reglas en la sección 4).
  - Todos los salones tienen proyector. Los salones sin número de equipos conocido tienen capacidad 40 provisional y `capacidadPorConfirmar: true`.
    - Aulas, sin computadoras: `E45-201`, `E45-301` y `E1-101`, las tres con 40 por confirmar.
    - Proyectos, sin computadoras: `E45-Telemática`, con 40 por confirmar.
    - Cómputo con capacidad confirmada (igual al número de equipos): `E40-DIBA` (23), `E40-DIBB` (23) y `E40-DIBC` (21), que son las salas A, B y C; `E34-SALAE` (18), que es la sala E; y `Sala D` (22).
    - Cómputo con 40 por confirmar: `E45-LAB ISYTE`, `E45-LR` (probablemente el Laboratorio de Redes) y `E34-SALA A`.
  - Salones fusionados o eliminados:
    - `E45-ISyTE`, de la tabla de la coordinación, se unió con `E45-LAB ISYTE` porque muy probablemente son el mismo salón.
    - Se eliminó `E40-Sala C`, que era la misma sala que E40-DIBC.
  - Restricciones:
    - Hora universitaria: jueves de 11 a 12 y de 16 a 17, obligatoria, para todos.
    - Actividades ISyTE: jueves de 10 a 11, obligatoria, para los grupos matutinos 931, 941 y 961 (`aplicaA` por grupos).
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
  - Los subgrupos salen de las asignaciones de la instancia (para 2026-2, del horario real). Si la instancia no trae asignación para un laboratorio, lleva `subgrupos: 2` cuando el grupo tiene más alumnos que la sala de cómputo más grande con capacidad confirmada (hoy 23); las capacidades provisionales no cuentan. Para la carga del profesor, el laboratorio en subgrupos cuenta doble.
  - Conserva las clases fijas de la instancia y les pone el profesor asignado a su componente.
  - Con las materias reales: 249 horas requeridas contra 528 disponibles (47%). Matutino: 116 contra 240 (48%). Vespertino: 133 contra 328 (41%).
- `datos/horario-real.json`: la misma instancia que `isyte-2026-2.json`, pero con las 127 clases publicadas en `horario`, sin profesor. Sirve para evaluar el horario real con la misma función de aptitud.
  - Solo la clase en salón virtual es fija; las demás tienen `fija: false`.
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
    - Hay bloques de 3 h seguidas: 941 Redes C, 961 Análisis y Diseño L y Cómputo Bioinspirado L, y 982 Laboratorio de Usabilidad C, que suma 3 h en dos bloques seguidos.
    - Muchos laboratorios tienen un solo subgrupo transcrito. El otro subgrupo no aparece en la imagen del grupo.
    - Horas fuera de lo común, que se tomaron tal como están publicadas: Redes de Computadoras (941) tiene 5 h de clase y ningún laboratorio o taller; Taller de Sistema Operativo Unix (931 y 932) tiene 4 h de taller.
    - Hay laboratorios sin subgrupos en grupos de más de 23 alumnos: 941 Estructuras de Datos (36 alumnos), los de 952 salvo Administración de Sistemas Operativos (38) y todos los de 961 (26), 972 (38) y 982 (26). Solo caben en las salas de cómputo con capacidad provisional de 40.
- `datos/ejemplo-mini.json`: proyecto mínimo y válido para explicar el formato en una diapositiva, no para pruebas.
  - Contiene: 1 grupo (931), 2 materias (una solo HC y otra HC + HL), 2 profesores, un aula y una sala de cómputo, la hora universitaria y 3 clases resueltas, una de ellas fija.
  - `scripts/ejemplo-mini.test.ts` (`npm test`, con `node --test`) lo compara contra un literal con `satisfies Proyecto`. Un JSON importado pierde los tipos literales, así que no se puede comprobar directamente con `satisfies`.
  - La prueba también verifica que el horario cubra las horas de cada asignación.

## 9. Pendientes

- Por confirmar con la coordinación:
  - Horarios de los subgrupos de laboratorio que no aparecen en las imágenes, para completar `datos/horario-real.json`.
  - Capacidad de `E45-LAB ISYTE`, `E45-LR` y `E34-SALA A`: los laboratorios sin subgrupos de 941, 952, 961, 972 y 982 dependen de ellas.
  - Capacidad real de cada salón (las aulas usan 40 como valor provisional).
  - Si la `Sala D` (22 equipos) sigue disponible para ISyTE.
  - Última hora de clase (20:00 o 21:00).
  - Turno: obligatorio o preferente.
