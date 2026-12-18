# Progreso

Última actualización: 2026-12-18.

## Hecho (verificado con pruebas: 54 pasando, typecheck sin errores)

### Motor adaptativo (`packages/game-core/src/adaptive`)
- Estados de dominio (sin evidencia → consolidado), nivel 1–5 y confianza baja/media/alta, por habilidad y por separado.
- Evaluación de respuestas: opción múltiple, numérica con coma decimal chilena, texto corto, ordenar, clasificar; las abiertas quedan "no calificable".
- Selección de habilidad (repaso vencido, prerrequisito con brecha, incertidumbre, práctica, extensión) y de ítem (dificultad cercana, sin repetir ítems ni grupos de variantes recientes).
- Sugerencia de 3 misiones variadas para que el niño elija.
- Ubicación inicial por asignatura con guardar/continuar y resultado provisional por habilidad.
- Repaso espaciado 1-3-7-14 días con recuperación suave (máx. 3 repasos al regresar).
- Ajuste adulto del nivel sin borrar evidencia.

### Economía (`packages/game-core/src/economy`)
- Monedas, cristales, materiales y XP con curva de niveles.
- Recompensas idempotentes con recibo, topes diarios por fuente/juego (hora de Chile), partida abandonada sin premio.
- Tienda: compra con saldo suficiente, rechazo sin cambios, nivel mínimo, cosméticos gratuitos iniciales, equipar.
- Almacenamiento reemplazable con concurrencia optimista (probado con reclamos simultáneos).

### Minijuegos (`packages/game-core/src/minigames`)
- Registro con reglas, tutorial, controles de teclado/táctiles y accesibilidad.
- Sesión: pausa, reanudar, terminar, abandonar, reiniciar, validación por repetición, solicitud de recompensa.
- **Corrientes del Cielo**: vuelo con gravedad, impulso, arcos de precisión, nubes y 3 plumas.
- **Jardín de Bloques**: cuadrícula 8×8, 10 figuras propias, rotación, líneas y combos.
- **Expedición Matemática**: puentes con desafíos elegidos por el motor, pistas, explicación, guía tras dos errores, ruta alternativa.

### Contenido (`packages/content`)

| Asignatura | Habilidades | Microlecciones | Ítems | Meta demo (12/habilidad) |
|---|---|---|---|---|
| Lenguaje | 4 | 4 | 16 | faltan 32 |
| Matemática | 4 | 4 | 60 (plantillas) | cumplida |
| Inglés | 4 | 4 | 16 | faltan 32 |
| Ciencias | 4 | 4 | 16 | faltan 32 |

Todo está en estado **borrador piloto**: no revisado por una persona y sin códigos OA verificados.

### App web (`apps/web`) — primera sección jugable
- Portada en 3D en vivo con logo, botón Jugar y aviso de partida local.
- Creador de avatar: vista 360° (botones y arrastre), pestañas Rostro, Ojos, Pelo, Ropa, Calzado y Extras, alias ficticio generado y guardado local.
- Plaza central: isla con playa, puente arqueado con faroles, plaza con rosa de los vientos, gran árbol lavanda con farolillos y casa del árbol, mesetas con casas y cascadas, islas flotantes, nubes y agua animada.
- Jugador en tercera persona: caminar, correr, saltar, colisiones con tronco/mesetas/faroles, sin caer al agua, cámara con giro, zoom y anti-colisión. Teclado y joystick táctil.
- Mascota inicial (zorrito) que sigue al jugador.
- HUD: alias, nivel y XP, monedas y cristales reales de la billetera, menú con ajustes (reducir movimiento, tamaño de texto, calidad).
- Todos los modelos son piezas PROVISIONALES hechas por código; se reemplazan por arte final sin cambiar la lógica.

## Pendiente (siguiente)
1. Completar ítems de Lenguaje, Inglés y Ciencias hasta 12 por habilidad (96 más), con revisión humana.
2. Verificar objetivos OA en curriculumnacional.cl y registrar código, curso, versión y URL.
3. Portales e interfaz de los tres minijuegos; isla personal.
4. Persistencia local de demostración (perfil, billetera, estado de aprendizaje) y panel adulto con datos ficticios.
5. Misiones (diarias/semanales/académicas), logros e hitos.
6. Glosario y buscador de contenidos.

## Limitaciones conocidas
- Los umbrales adaptativos son propuestas sin validación pedagógica.
- Con solo 2 ítems diagnósticos por habilidad en Lenguaje, Inglés y Ciencias, la ubicación inicial de esas materias tiene poca resolución.
- No hay interfaz ni servidor todavía: nada de esto se puede "jugar" aún en un navegador.
