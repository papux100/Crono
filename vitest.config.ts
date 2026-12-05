import path from 'node:path'
import { defineConfig } from 'vitest/config'

// Configuración propia de las pruebas, sin los plugins de React y Tailwind de vite.config.ts.
// Se corre con `npm test` (scripts/pruebas.ts), no con `npx vitest` directo: ver ahí por qué.
export default defineConfig({
  // Alias `@/` como en vite.config.ts, para probar módulos de la interfaz que lo usan (p. ej. src/lib/archivo.ts).
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
})
