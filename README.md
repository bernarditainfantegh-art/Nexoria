# NEXORIA

*Nombre de trabajo.* Videojuego web 3D educativo: un archipiélago explorable donde el aprendizaje (Lenguaje, Matemática, Inglés y Ciencias) es parte de la aventura. Especificación: [docs/especificacion.md](docs/especificacion.md).

## Estado actual

Esta entrega contiene el **núcleo de reglas** (sin interfaz todavía):

| Paquete | Qué incluye |
|---|---|
| `@nexoria/game-core` | Motor adaptativo por habilidad (dominio, confianza, prerrequisitos, repaso espaciado, ubicación inicial), economía (billetera idempotente, topes diarios, tienda, niveles) y reglas de los 3 minijuegos del Hito 1. |
| `@nexoria/content` | 16 habilidades (4 por asignatura), 16 microlecciones, 4 textos originales y 108 ítems piloto, con validador. |

Detalle y pendientes en [docs/progreso.md](docs/progreso.md).

## Requisitos

- Node.js 22 o superior.

## Uso

```bash
npm install
npm run dev         # abre la demo en http://localhost:5173
npm test            # pruebas unitarias e integración de reglas
npm run typecheck   # verificación de tipos
```
