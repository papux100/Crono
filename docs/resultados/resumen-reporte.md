# Resumen para la sección de resultados del reporte

Todas las cifras salen de los archivos de esta carpeta (`corridas.csv`, `convergencia.csv` y `comparacion.csv`), del experimento del 1 de diciembre de 2026 (`npm run experimentos`), salvo donde se indica otra fuente. Las medias van con su desviación estándar muestral (n − 1).

## 1. Instancia sintética (`datos/sintetico.json`)

| Elemento | Cantidad |
|---|---|
| Grupos | 7 (3.º a 8.º semestre): 931 (25 alumnos), 932 (25), 941 (36), 952 (38), 961 (26), 972 (38), 982 (26) |
| Materias | 45 (las del horario publicado de 2026-2) |
| Asignaciones (componente HC, HL o HT de una materia en un grupo) | 115: 47 de clase, 33 de taller y 35 de laboratorio |
| Laboratorios divididos en subgrupos | 17, todos por capacidad: 941: 4, 952: 8, 972: 5 |
| Clases a programar (bloques) | 141: 140 que mueve el algoritmo y 1 fija (931 Metodología de la Investigación T, en línea) |
| Horas-salón por semana | 259 |
| Profesores | 18 sintéticos: 4 de tiempo completo, 7 vespertinos, 4 matutinos y 3 con poca disponibilidad |
| Salones | 11: 10 físicos (3 aulas y 7 salas de cómputo) y 1 virtual |
| Restricciones obligatorias | 4 (hora universitaria y Actividades ISyTE) |
| Casillas por semana | 70 por grupo o salón (lunes a viernes, de 7 a 21, en casillas de 1 h); 700 casillas de salón físico |

## 2. Configuración del experimento

| Parámetro | Memético | Genético (AG puro) |
|---|---|---|
| Población | 80 | 80 |
| Selección | Torneo de 2 | Torneo de 2 |
| Cruza (por grupo) | 0.8 | 0.8 |
| Mutación (un movimiento de N1, N2 o N3) | 0.5 | 0.5 |
| Elitismo | 2 mejores | 2 mejores |
| Población inicial | Heurística (lo más restringido primero) + búsqueda local | Heurística (lo más restringido primero), sin búsqueda local |
| Búsqueda local | LS1 (hasta 200 movimientos evaluados) y LS2 en todos los hijos (fracción 1.0) | No |
| Paro | 900 000 evaluaciones de la aptitud | 900 000 evaluaciones de la aptitud |

- Presupuesto: 900 000 evaluaciones de la aptitud por corrida, igual para los dos. Generaciones y paro sin mejora quedan sin límite práctico; solo para el presupuesto. El límite se revisa al terminar cada generación, así que el memético se pasa a lo más una generación (promedio de 909 603 evaluaciones; el genético, 900 044).
- Semillas: 1 a 10 para cada algoritmo (20 corridas en total).
- Pesos de las reglas blandas: los de por defecto (bloque largo 50, hueco 10, fuera de turno 10, misma materia el mismo día 5, "prefiere no" 5, restricción preferente 5, laboratorio antes que la clase 3, fragmentación 3, horario parejo 3, cambio de salón 2, HC o HT en sala de cómputo 1, cambio de edificio 0).
- Máquina: AMD Ryzen 7 3750H (4 núcleos, 8 hilos), 15.4 GB de RAM, Windows 11 Home, Node.js 24.22. Cada corrida usa un solo hilo.

## 3. Memético contra genético

| | Memético | Genético |
|---|---|---|
| Duras (horas en violación) | 0.0 ± 0.0 | 0.7 ± 0.8 |
| Blandas (todas las corridas) | 452.1 ± 43.3 (mejor 397, peor 520) | 722.3 ± 92.3 (mejor 593, peor 897) |
| Blandas, solo corridas sin choques | 452.1 ± 43.3 (las 10) | 744.8 ± 125.3 (5 corridas: semillas 1, 2, 3, 9 y 10) |
| Corridas sin choques (0 duras) | 10 de 10 | 5 de 10 (las otras 5 terminan con 1 o 2 h de choque) |
| Generación en que llega a 0 duras | 1.5 ± 0.7 (entre la 0 y la 2) | 5 281 ± 3 510 (entre la 493 y la 8 893; solo las 5 que llegan) |
| Evaluaciones hasta 0 duras | 44 141 ± 12 339 | 412 014 ± 273 797 |
| Tiempo hasta 0 duras | 3.4 ± 0.9 s | 29.6 ± 19.3 s |
| Tiempo por corrida | 63.4 ± 1.6 s | 64.6 ± 1.6 s |
| Generaciones por corrida | 51 | 11 538 |

Prueba t de Welch sobre las blandas finales (dos colas, α = 0.05):

| Comparación | t | Grados de libertad | p |
|---|---|---|---|
| Memético (10) contra genético (10) | −8.382 | 12.79 | 1.5 × 10⁻⁶ |
| Memético (10) contra genético solo sin choques (5) | −5.074 | 4.49 | 0.0052 |

- Las dos diferencias son significativas. La primera compara también horarios del genético con choques; la segunda solo horarios válidos de los dos.
- Las 5 corridas del genético sin choques (593 a 897) quedan todas por encima de la peor del memético (520).
- La evolución de la mejor aptitud contra las evaluaciones está en `convergencia.csv` (una fila por mejora del mejor).

## 4. Desglose del mejor horario (memético, semilla 6)

0 duras y 397 de penalización blanda.

| Regla blanda | Peso | Cantidad | Penalización |
|---|---|---|---|
| Fuera de turno (horas) | 10 | 14 | 140 |
| Laboratorio antes que la clase (materias) | 3 | 23 | 69 |
| Cambio de salón (pares de bloques) | 2 | 34 | 68 |
| Horario parejo (horas de diferencia) | 3 | 21 | 63 |
| Hueco (horas) | 10 | 3 | 30 |
| Misma materia el mismo día (horas de más) | 5 | 4 | 20 |
| HC o HT en sala de cómputo (horas) | 1 | 7 | 7 |
| Bloque de más de 2 h | 50 | 0 | 0 |
| Fragmentación (bloques de más) | 3 | 0 | 0 |
| "Prefiere no" del profesor (horas) | 5 | 0 | 0 |
| Restricción preferente (horas) | 5 | 0 | 0 |
| Cambio de edificio (pares) | 0 | 21 | 0 |
| **Total** | | | **397** |

Fuente: fila `memetico,6` de `corridas.csv`.

## 5. Mejor horario contra el horario publicado

Cada uno se evalúa con la misma función de aptitud y con su propio proyecto: el generado con `datos/sintetico.json` y el publicado con `datos/horario-real.json` (las 126 clases publicadas de 2026-2).

Reglas excluidas de la comparación: choque de profesor, disponibilidad del profesor, máximo de horas por día y "prefiere no". El horario publicado no trae profesores, así que esas reglas no se pueden medir en él. En el generado valen 0 de todos modos.

| Regla | Tipo | Publicado | Generado |
|---|---|---|---|
| Capacidad del salón | dura (h) | 100 | 0 |
| Laboratorio sin computadoras | dura (h) | 28 | 0 |
| Fuera del horario, restricción obligatoria, horas sin cubrir, clase sin asignación, choque de grupo, choque de salón, salón ocupado y proyector | dura (h) | 0 | 0 |
| **Total de duras** | | **128 h** | **0 h** |
| Bloque de más de 2 h | blanda | 11 (550) | 0 (0) |
| Fuera de turno | blanda | 27 (270) | 14 (140) |
| HC o HT en sala de cómputo | blanda | 88 (88) | 7 (7) |
| Cambio de salón | blanda | 35 (70) | 34 (68) |
| Laboratorio antes que la clase | blanda | 15 (45) | 23 (69) |
| Misma materia el mismo día | blanda | 11 (55) | 4 (20) |
| Horario parejo | blanda | 17 (51) | 21 (63) |
| Hueco | blanda | 2 (20) | 3 (30) |
| Fragmentación | blanda | 4 (12) | 0 (0) |
| Cambio de edificio (peso 0) | blanda | 24 (0) | 21 (0) |
| Restricción preferente | blanda | 0 (0) | 0 (0) |
| **Total de blandas** | | **1161** | **397** |

Las blandas van como cantidad (penalización). Fuente: `comparacion.csv`.

- El generado es mejor en bloques de más de 2 h, fuera de turno, HC o HT en sala de cómputo, misma materia, fragmentación y cambio de salón. Es peor en laboratorio antes que la clase, horario parejo y huecos.
- La comparación no es del todo pareja: el publicado da los laboratorios al grupo completo aunque no quepa en el salón, y solo divide uno (952 Administración de Sistemas Operativos L). Por eso tiene 128 h duras de capacidad y equipo. El generado divide 17 laboratorios por capacidad, y su profesor da cada uno dos veces.

## 6. Laboratorios emparejados en el mejor horario

En el mejor horario, los 17 laboratorios divididos quedaron emparejados: cada uno tiene al menos un bloque a la misma hora que el otro subgrupo de otra materia del mismo grupo (por ejemplo, la A en el laboratorio de una materia mientras la B está en el de otra). Por grupo: 941: 4 de 4, 952: 8 de 8 y 972: 5 de 5. En total, hay 32 horas a la semana en que la A y la B del mismo grupo están a la vez en laboratorios de materias distintas.

Fuente: `resultados/experimentos/mejor-horario.json`, que genera el mismo experimento pero no se versiona (`resultados/` está en `.gitignore`); el conteo se hizo sobre ese archivo.

Esto depende del supuesto de subgrupos fijos (la A son los mismos alumnos en todas las materias del grupo, y la B también). Ese supuesto está respaldado por horarios publicados de otras carreras de FIAD y falta confirmarlo con la coordinación de ISyTE (ver `docs/contexto.md`, secciones 4 y 9).
