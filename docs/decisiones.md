# Registro de decisiones

## D-001 · Monorepo con npm workspaces y TypeScript (2026-12-18)
npm workspaces (sin herramientas extra) con `packages/*`; luego `apps/*`. TypeScript 7.1 (`tsc -b` con referencias de proyecto) y Vitest 5.1, versiones instaladas y comprobadas.

## D-002 · Reglas como funciones puras y deterministas (2026-12-18)
`game-core` no depende de navegador ni servidor. Cada operación recibe estado y devuelve uno nuevo. Ventajas: misma lógica en cliente (predicción) y servidor (autoridad), persistencia trivial en JSON, pruebas sin simulaciones.

## D-003 · Motor adaptativo por reglas configurables (2026-12-18)
Según §7.4: reglas deterministas en `DEFAULT_ADAPTIVE_CONFIG`, no un modelo psicométrico.
- Subir: ≥5 respuestas válidas a ítems distintos del nivel actual con ≥4 aciertos autónomos.
- Brecha: 2 errores conceptuales distintos en los últimos 6 intentos del nivel → señal y sugerencia de prerrequisito; 3 → bajar un escalón.
- Prerrequisitos: con evidencia deben estar al menos en "práctica"; sin evidencia no bloquean niveles 1–3 pero sí 4–5 (decisión propia, ajustable).
- Competente: 8 de 10 aciertos autónomos en ítems distintos y ≥2 sesiones. Consolidado: además, un acierto autónomo en una sesión posterior.
- Repaso: 1, 3, 7 y 14 días; un error en repaso reabre práctica (sin quitar recompensas).
- Tras un error, la explicación mostrada cuenta como ayuda: un acierto posterior en el mismo ítem es "con ayuda".
Son propuestas de diseño que deben ajustarse con pilotaje pedagógico.

## D-004 · Ubicación inicial por escalera (2026-12-18)
Bloques de 8–12 ítems por asignatura (hasta 16 si falta evidencia). Acierto autónomo → probar un nivel más; 2 errores seguidos → bajar uno o, en el nivel 1, explorar prerrequisitos. El resultado se marca siempre "provisional" por habilidad.

## D-005 · Economía idempotente con concurrencia optimista (2026-12-18)
Cada operación lleva `txId` derivado de algo único (p. ej. `minijuego:<juego>:<sesión>`); repetirla devuelve el mismo recibo. `WalletStore.save` falla si cambió la versión y la transacción se reintenta. Topes diarios por fuente y por juego en hora de Chile; lo que excede el tope se informa en el recibo (`cappedOut`). Valores iniciales de §8.

## D-006 · Minijuegos con validación por repetición (2026-12-18)
Cada juego define `create(seed, dificultad, params)`, `step(estado, entrada)` y `result(estado)`. El servidor valida reproduciendo las entradas. Esto verifica la coherencia de la puntuación con las entradas, pero no que la partida la haya jugado el niño ni el tiempo real empleado.

## D-007 · Contenido piloto sin códigos OA (2026-12-18)
No se pudo verificar todavía cada objetivo en curriculumnacional.cl, así que `curriculum.status = "pendiente_verificacion"` y `oa = []`. Todo el contenido redactado con IA queda como borrador piloto. Matemática usa plantillas deterministas probadas contra un cálculo independiente; las otras materias tienen ítems escritos a mano (4 por habilidad por ahora).

## D-008 · Arte provisional por código con React Three Fiber (2026-12-18)
La app web usa Vite 8, React 19, Three.js 0.187 y React Three Fiber 9 / drei 10. Avatar, mascota y mundo se construyen con geometría y materiales por código, con la paleta y composición de las referencias de la propietaria, hasta decidir el origen del arte final (propio, CC0 o encargado). Fuentes Cinzel y Nunito (OFL 1.1) empaquetadas localmente, sin URLs externas.

## D-009 · Movimiento propio en lugar de motor de física (2026-12-18)
Para la plaza basta con áreas caminables, obstáculos circulares, gravedad y salto. Se implementó como función pura probada (`apps/web/src/world/movement.ts`) en vez de Rapier, que añadiría WASM y complejidad. Se reevaluará para minijuegos con físicas.

## D-010 · Modelos con luz pintada y biblioteca 2D primero (2026-12-19)
Los modelos de Meshy traen iluminación pintada en la textura y repiten la cara frontal atrás: se muestran sin luz (MeshBasicMaterial), la cámara se mantiene frontal con giro acotado y las colisiones son formas simples propias, independientes de la malla. La biblioteca usa primero la ilustración `Interior.png` (carga liviana, buena en celulares); la sala 3D queda experimental y se carga solo bajo demanda hasta verificar escala, obstáculos y colisiones.
