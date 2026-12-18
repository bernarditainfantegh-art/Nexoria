import { blockGarden } from "./block-garden.js";
import { mathExpedition } from "./math-expedition.js";
import { skyCurrents } from "./sky-currents.js";
import type { AnyMinigame } from "./types.js";

/**
 * Registro de minijuegos disponibles. Solo se listan juegos con reglas completas:
 * la interfaz no debe mostrar botones de juegos que aún no existen.
 */
const REGISTRY = new Map<string, AnyMinigame>();

export function registerMinigame(def: AnyMinigame): void {
  if (REGISTRY.has(def.id)) throw new Error(`Minijuego duplicado: ${def.id}`);
  REGISTRY.set(def.id, def);
}

export function getMinigame(id: string): AnyMinigame | undefined {
  return REGISTRY.get(id);
}

export function listMinigames(): AnyMinigame[] {
  return [...REGISTRY.values()];
}

registerMinigame(skyCurrents);
registerMinigame(blockGarden);
registerMinigame(mathExpedition);
