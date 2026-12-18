import type { Difficulty } from "../adaptive/types.js";
import type { RewardRequest } from "../economy/wallet.js";
import type { GameResult, MinigameDefinition } from "./types.js";

/**
 * Sesión de minijuego: pausa, reanudar, reiniciar, terminar, abandonar y registro
 * de entradas para validar en servidor. Una sesión abandonada no genera premio;
 * reiniciar crea una sesión nueva (la anterior queda abandonada).
 */
export type SessionStatus = "activa" | "pausada" | "terminada" | "abandonada";

export interface MinigameSession<TParams, TState, TInput> {
  sessionId: string;
  gameId: string;
  gameVersion: string;
  seed: string;
  difficulty: Difficulty;
  params: TParams;
  status: SessionStatus;
  state: TState;
  inputs: TInput[];
}

export function startSession<P, S, I>(
  def: MinigameDefinition<P, S, I>,
  sessionId: string,
  seed: string,
  difficulty: Difficulty,
  params: P,
): MinigameSession<P, S, I> {
  if (!def.difficulties.includes(difficulty)) throw new RangeError(`${def.id} no admite dificultad ${difficulty}`);
  return {
    sessionId,
    gameId: def.id,
    gameVersion: def.version,
    seed,
    difficulty,
    params,
    status: "activa",
    state: def.create(seed, difficulty, params),
    inputs: [],
  };
}

export function sessionInput<P, S, I>(
  def: MinigameDefinition<P, S, I>,
  session: MinigameSession<P, S, I>,
  input: I,
): MinigameSession<P, S, I> {
  if (session.status !== "activa") return session; // en pausa o terminada: se ignora
  const state = def.step(session.state, input);
  const finished = def.result(state).phase !== "jugando";
  return { ...session, state, inputs: [...session.inputs, input], status: finished ? "terminada" : "activa" };
}

export function pauseSession<P, S, I>(s: MinigameSession<P, S, I>): MinigameSession<P, S, I> {
  return s.status === "activa" ? { ...s, status: "pausada" } : s;
}

export function resumeSession<P, S, I>(s: MinigameSession<P, S, I>): MinigameSession<P, S, I> {
  return s.status === "pausada" ? { ...s, status: "activa" } : s;
}

/** El jugador decide terminar: la partida se cierra con lo logrado hasta ahora. */
export function finishSession<P, S, I>(s: MinigameSession<P, S, I>): MinigameSession<P, S, I> {
  return s.status === "activa" || s.status === "pausada" ? { ...s, status: "terminada" } : s;
}

export function abandonSession<P, S, I>(s: MinigameSession<P, S, I>): MinigameSession<P, S, I> {
  return s.status === "terminada" ? s : { ...s, status: "abandonada" };
}

export function restartSession<P, S, I>(
  def: MinigameDefinition<P, S, I>,
  s: MinigameSession<P, S, I>,
  newSessionId: string,
  newSeed: string = s.seed,
): { abandoned: MinigameSession<P, S, I>; fresh: MinigameSession<P, S, I> } {
  return { abandoned: abandonSession(s), fresh: startSession(def, newSessionId, newSeed, s.difficulty, s.params) };
}

/** Reproduce una partida desde cero con las entradas registradas. */
export function replay<P, S, I>(def: MinigameDefinition<P, S, I>, seed: string, difficulty: Difficulty, params: P, inputs: readonly I[]): S {
  let state = def.create(seed, difficulty, params);
  for (const input of inputs) state = def.step(state, input);
  return state;
}

export interface ResultClaim<P, I> {
  gameId: string;
  gameVersion: string;
  seed: string;
  difficulty: Difficulty;
  params: P;
  inputs: I[];
  claimedScore: number;
}

/**
 * Validación en servidor: repite la partida y compara. Solo es confiable para lo
 * que depende de las entradas registradas; el tiempo real de juego y si quien juega
 * es realmente el niño no pueden verificarse por este medio.
 */
export function validateClaim<P, S, I>(
  def: MinigameDefinition<P, S, I>,
  claim: ResultClaim<P, I>,
): { valid: true; result: GameResult } | { valid: false; reason: string } {
  if (claim.gameId !== def.id) return { valid: false, reason: "juego distinto" };
  if (claim.gameVersion !== def.version) return { valid: false, reason: "versión de reglas distinta" };
  if (!def.difficulties.includes(claim.difficulty)) return { valid: false, reason: "dificultad no admitida" };
  const result = def.result(replay(def, claim.seed, claim.difficulty, claim.params, claim.inputs));
  if (result.score !== claim.claimedScore) return { valid: false, reason: "la puntuación no coincide con la repetición" };
  return { valid: true, result };
}

/** Traduce una sesión cerrada a una solicitud de recompensa (una sola vez por sesión). */
export function sessionRewardRequest<P, S, I>(
  def: MinigameDefinition<P, S, I>,
  s: MinigameSession<P, S, I>,
): { txId: string; request: RewardRequest } {
  const r = def.result(s.state);
  const validParticipation = s.status === "terminada" && s.inputs.length > 0;
  return {
    txId: `minijuego:${s.gameId}:${s.sessionId}`,
    request: {
      type: "minijuego",
      gameId: s.gameId,
      objectivesMet: r.objectivesMet,
      objectivesTotal: r.objectivesTotal,
      validParticipation,
    },
  };
}
