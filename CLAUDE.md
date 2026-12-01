# CRONO

Aplicación web que genera y edita horarios de clase para la carrera de Ingeniería en Software y Tecnologías Emergentes (ISyTE), FIAD, UABC, usando un algoritmo memético (algoritmo genético + búsqueda local).

Proyecto final de la materia Cómputo Bioinspirado, periodo 2026-2. Entrega del reporte y la presentación: jueves 3 de diciembre de 2026.

El contexto completo (problema, reglas, modelo de datos, diseño del algoritmo y pantallas) está en @docs/contexto.md

## Stack

- React + Vite + TypeScript
- shadcn/ui para componentes, Zustand para estado, Recharts para gráficas, SheetJS (xlsx) para exportar
- El algoritmo corre en un Web Worker y reporta progreso con `postMessage`
- Sin backend: el proyecto se guarda y se abre como un solo archivo JSON (más un respaldo en localStorage)
- Despliegue en Vercel

## Estructura

```
src/
  modelo/        tipos del proyecto (contrato entre la interfaz y el algoritmo)
  algoritmo/     TypeScript puro: aptitud, operadores, búsqueda local
  worker/        envuelve el algoritmo y reporta progreso
  store/         store de Zustand con el proyecto completo
  pantallas/     MapaCurricular, Grupos, Restricciones, Profesores, Salones,
                 Configuracion, Horarios, VistaGeneral, Ejecutar
  componentes/   Cuadricula (semanal, reutilizable), PanelDerecho, etc.
scripts/
  experimentos.ts   corre el algoritmo N veces desde Node y guarda CSV
```

## Reglas para el código

- `src/algoritmo/` no importa React, DOM ni nada del navegador: debe poder correr igual en el worker y en Node.
- El tipo `Proyecto` de `src/modelo/` es la única fuente de verdad. El store, el JSON guardado y la entrada del algoritmo usan esa misma forma.
- La función de aptitud es una sola y se usa en dos lugares: dentro del algoritmo y en la edición manual para marcar choques en vivo.
- Las clases marcadas como `fija` nunca las mueve el algoritmo.
- Textos de la interfaz y comentarios en español.
- Profesores identificados por código (P01, P02...), nunca por nombre real.

## Git

- Trabajar solo en `main`: no crear ramas nuevas. Los commits van directo a `main`.

## Nombres

- La aplicación se llama CRONO.
- La vista con todas las clases de la carrera (antes llamada "CRONO" en el boceto) se llama ahora **Vista general**, para no confundirla con el nombre de la app.
