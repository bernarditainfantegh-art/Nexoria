import type { Difficulty } from "../adaptive/types.js";

/**
 * Contrato común de minijuegos (sección 6).
 * Las reglas son deterministas: dados semilla, dificultad, parámetros y la lista de
 * entradas, cualquier cliente o el servidor reproducen exactamente la misma partida.
 * Así el servidor valida puntuaciones repitiendo las entradas, sin confiar en el cliente.
 */

export type GameMode = "individual" | "asincrono" | "cooperativo" | "competitivo";
export type Presentation = "2d" | "2.5d" | "3d";

export type GamePhase = "jugando" | "victoria" | "fin";

export interface GameResult {
  phase: GamePhase;
  score: number;
  objectivesMet: number;
  objectivesTotal: number;
  /** Descripción legible de cada objetivo y si se cumplió. */
  objectives: { id: string; label: string; met: boolean }[];
}

export interface MinigameDefinition<TParams, TState, TInput> {
  id: string;
  version: string;
  name: string;
  summary: string;
  modes: GameMode[];
  presentation: Presentation;
  rules: string[];
  tutorial: string[];
  controls: { keyboard: string[]; touch: string[] };
  accessibility: string[];
  difficulties: Difficulty[];
  /** Parámetros por defecto (p. ej. los desafíos de una misión). */
  defaultParams?: TParams;
  create(seed: string, difficulty: Difficulty, params: TParams): TState;
  /** Aplica una entrada. Si la partida terminó, devuelve el mismo estado. */
  step(state: TState, input: TInput): TState;
  result(state: TState): GameResult;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyMinigame = MinigameDefinition<any, any, any>;
