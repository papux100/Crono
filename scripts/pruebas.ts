// Corre Vitest (npm test). Los argumentos se pasan tal cual: npm test -- aptitud
//
// En Windows, si la terminal abre el proyecto con la unidad en minúscula (c:\...), Vitest carga dos
// copias de sí mismo y no encuentra las pruebas ("failed to find the current suite"). Este script
// lo arranca desde la misma carpeta con la unidad en mayúscula.

import { spawnSync } from 'node:child_process'
import path from 'node:path'

const raiz = path.resolve(import.meta.dirname, '..').replace(/^[a-z]:/, (unidad) => unidad.toUpperCase())
const vitest = path.join(raiz, 'node_modules', 'vitest', 'vitest.mjs')
const { status } = spawnSync(process.execPath, [vitest, 'run', ...process.argv.slice(2)], { cwd: raiz, stdio: 'inherit' })
process.exit(status ?? 1)
