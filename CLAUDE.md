# NEXORIA — instrucciones para Claude

Videojuego web educativo para niños de 10–14 años (español de Chile). Especificación completa: [docs/especificacion.md](docs/especificacion.md). Estado: [docs/progreso.md](docs/progreso.md). Decisiones: [docs/decisiones.md](docs/decisiones.md).

## Comandos
- `npm install` — instala dependencias (npm workspaces).
- `npm test` — pruebas (Vitest).
- `npm run typecheck` — TypeScript en modo proyecto (`tsc -b`).

## Estructura
- `packages/game-core` — reglas puras y deterministas: motor adaptativo (`src/adaptive`), economía (`src/economy`), minijuegos (`src/minigames`). Sin dependencias de navegador ni servidor.
- `packages/content` — base de conocimientos versionada (JSON + plantillas matemáticas) y validador.
- `apps/web` — demo jugable (Vite + React Three Fiber): portada, creador de avatar, plaza 3D. `npm run dev`.
- Pendiente: `apps/server`, `packages/ui`, `assets`.

## Reglas permanentes
- Funciones puras que devuelven estado nuevo; todo estado debe sobrevivir `JSON.parse(JSON.stringify(x))`.
- Nivel ≠ dominio ≠ curso. La velocidad nunca es parámetro. Omisiones/desconexiones/no calificables no son errores.
- Economía: toda operación con `txId` idempotente; nunca saldo negativo; el servidor decide.
- Minijuegos: deterministas por semilla; el servidor valida repitiendo entradas.
- Contenido: no inventar códigos OA; todo lo redactado con IA queda `reviewStatus: "borrador"` y `pilot: true` hasta revisión humana.
- Sin publicidad, compras reales, cajas aleatorias, chat libre ni rachas punitivas.
- Preguntar antes de push, PR, gastos o servicios externos. No subir datos de menores ni credenciales.
