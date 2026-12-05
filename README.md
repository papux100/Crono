<p align="center">
  <img src="public/crono-logo.png" alt="CRONO" width="360">
</p>

# CRONO

Aplicación web que genera y edita horarios de clase para la carrera de Ingeniería en Software y Tecnologías Emergentes (ISyTE) de la FIAD, UABC.
Usa un algoritmo memético (algoritmo genético con búsqueda local) que corre en el navegador, sin servidor: el proyecto se guarda y se abre como un archivo JSON.

## Requisitos

- Node.js 22.18 o más nuevo. Los scripts de `scripts/` son TypeScript y Node los corre directamente.

## Uso

```sh
npm install
npm run dev
```

`npm run dev` abre la aplicación en modo desarrollo (Vite). Al abrirla carga el ejemplo sintético (`datos/sintetico.json`).

## Scripts

| Script | Qué hace |
|---|---|
| `npm run build` | Revisa los tipos y genera la versión de producción en `dist/`. |
| `npm run preview` | Sirve la versión de producción de `dist/` para probarla. |
| `npm run lint` | Revisa el código con oxlint. |
| `npm test` | Corre las pruebas (Vitest): aptitud, algoritmo, factibilidad, modelo y archivos de datos. |
| `npm run humo` | Prueba de humo de la interfaz: renderiza cada pantalla con los dos ejemplos y revisa textos clave. |
| `npm run evaluar -- <proyecto.json>` | Evalúa el horario de un proyecto con la función de aptitud e imprime el desglose por regla y las violaciones. |
| `npm run correr -- <proyecto.json>` | Corre el algoritmo una vez desde Node, muestra el progreso y guarda el resultado en `resultados/`. Acepta `--semilla`, `--tipo memetico\|genetico`, `--generaciones`, `--poblacion` y otros. |
| `npm run experimentos` | Compara el memético contra el genético puro (10 semillas, 900 000 evaluaciones por corrida) y guarda los CSV en `resultados/experimentos/`. |
| `npm run importar:real` | Regenera `datos/isyte-2026-2.json` y `datos/horario-real.json` a partir del horario publicado transcrito (`datos/horarios-reales.csv`). |
| `npm run generar:sintetico` | Regenera `datos/sintetico.json`: profesores sintéticos y asignaciones sobre la instancia base, con semilla fija. |

El contexto completo del proyecto (problema, reglas, modelo de datos, algoritmo y resultados) está en [docs/contexto.md](docs/contexto.md).
