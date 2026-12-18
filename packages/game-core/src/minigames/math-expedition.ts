import type { Difficulty, Outcome } from "../adaptive/types.js";
import { evaluateResponse, toOutcome, type AnswerSpec, type Response } from "../adaptive/evaluate.js";
import type { GameResult, MinigameDefinition } from "./types.js";

/**
 * Expedición Matemática — una ruta de puentes y mecanismos que se activan
 * resolviendo desafíos. Los desafíos los elige el motor adaptativo para cada
 * jugador (misma aventura, ítems distintos según su nivel), así que el puntaje
 * premia completar la expedición y el esfuerzo, no el nivel absoluto.
 *
 * - Pista: se puede pedir en cualquier momento (convierte el acierto en "con ayuda").
 * - Error: se muestra la explicación y se puede reintentar.
 * - Segundo error: la guía resuelve el puente con el ejemplo trabajado y la ruta sigue.
 * - Omitir: se toma una ruta alternativa; no cuenta como error.
 */

export interface ExpeditionChallenge {
  itemId: string;
  skillId: string;
  difficulty: Difficulty;
  /** Contexto narrativo del puente, p. ej. "El puente necesita 3/4 de las tablas…". */
  prompt: string;
  answer: AnswerSpec;
  hints: string[];
  explanation: string;
}

export interface ExpeditionParams {
  challenges: ExpeditionChallenge[];
}

export type BridgeStatus = "pendiente" | "autonomo" | "con_ayuda" | "guiado" | "omitido";

export interface ExpeditionAttemptLog {
  itemId: string;
  skillId: string;
  difficulty: Difficulty;
  outcome: Outcome;
  hintsUsed: number;
  misconceptionId?: string;
}

export interface ExpeditionState {
  challenges: ExpeditionChallenge[];
  current: number;
  bridges: { itemId: string; status: BridgeStatus; errors: number; hintsUsed: number }[];
  /** Registro para el motor adaptativo (el llamador lo convierte en Attempt). */
  attempts: ExpeditionAttemptLog[];
  feedback?: { kind: "correcto" | "error" | "guiado" | "pista" | "no_calificable"; text: string };
  phase: GameResult["phase"];
}

export type ExpeditionInput = { type: "pista" } | { type: "responder"; response: Response } | { type: "omitir" };

export const MAX_ERRORS_PER_BRIDGE = 2;
const POINTS: Record<BridgeStatus, number> = { pendiente: 0, autonomo: 100, con_ayuda: 70, guiado: 40, omitido: 0 };

function create(_seed: string, _difficulty: Difficulty, params: ExpeditionParams): ExpeditionState {
  if (params.challenges.length === 0) throw new RangeError("La expedición necesita al menos un desafío");
  return {
    challenges: params.challenges,
    current: 0,
    bridges: params.challenges.map((c) => ({ itemId: c.itemId, status: "pendiente", errors: 0, hintsUsed: 0 })),
    attempts: [],
    phase: "jugando",
  };
}

function advance(s: ExpeditionState): void {
  s.current++;
  if (s.current >= s.challenges.length) s.phase = "victoria";
}

function step(state: ExpeditionState, input: ExpeditionInput): ExpeditionState {
  if (state.phase !== "jugando") return state;
  const s = structuredClone(state);
  const ch = s.challenges[s.current]!;
  const br = s.bridges[s.current]!;

  if (input.type === "pista") {
    const hint = ch.hints[br.hintsUsed];
    if (hint === undefined) return state;
    br.hintsUsed++;
    s.feedback = { kind: "pista", text: hint };
    return s;
  }

  if (input.type === "omitir") {
    s.attempts.push({ itemId: ch.itemId, skillId: ch.skillId, difficulty: ch.difficulty, outcome: "omision", hintsUsed: br.hintsUsed });
    br.status = "omitido";
    s.feedback = undefined;
    advance(s);
    return s;
  }

  const ev = evaluateResponse(ch.answer, input.response);
  // Tras un error se mostró la explicación: un acierto posterior cuenta como "con ayuda".
  const effectiveHints = br.hintsUsed + (br.errors > 0 ? 1 : 0);
  const outcome = toOutcome(ev, effectiveHints);
  if (outcome === "omision" || outcome === "no_calificable") {
    s.feedback = { kind: "no_calificable", text: "No pudimos leer la respuesta. Revisa el formato e inténtalo otra vez." };
    return s;
  }
  const log: ExpeditionAttemptLog = { itemId: ch.itemId, skillId: ch.skillId, difficulty: ch.difficulty, outcome, hintsUsed: br.hintsUsed };
  if (ev.misconceptionId) log.misconceptionId = ev.misconceptionId;
  s.attempts.push(log);

  if (outcome === "acierto_autonomo" || outcome === "acierto_con_ayuda") {
    br.status = outcome === "acierto_autonomo" ? "autonomo" : "con_ayuda";
    s.feedback = { kind: "correcto", text: ch.explanation };
    advance(s);
    return s;
  }

  br.errors++;
  if (br.errors >= MAX_ERRORS_PER_BRIDGE) {
    br.status = "guiado";
    s.feedback = { kind: "guiado", text: ch.explanation };
    advance(s);
  } else {
    s.feedback = { kind: "error", text: ch.explanation };
  }
  return s;
}

function result(s: ExpeditionState): GameResult {
  const done = s.phase === "victoria";
  const objectives = [
    { id: "completar", label: "Completar la expedición", met: done },
    { id: "sin_omitir", label: "Intentar todos los puentes", met: done && s.bridges.every((b) => b.status !== "omitido") },
    { id: "autonomo", label: "Activar un puente sin ayuda", met: s.bridges.some((b) => b.status === "autonomo") },
  ];
  return {
    phase: s.phase,
    score: s.bridges.reduce((acc, b) => acc + POINTS[b.status], 0),
    objectivesMet: objectives.filter((o) => o.met).length,
    objectivesTotal: objectives.length,
    objectives,
  };
}

export const mathExpedition: MinigameDefinition<ExpeditionParams, ExpeditionState, ExpeditionInput> = {
  id: "expedicion-matematica",
  version: "1.0.0",
  name: "Expedición Matemática",
  summary: "Activa puentes y mecanismos resolviendo desafíos matemáticos a tu medida.",
  modes: ["individual"],
  presentation: "3d",
  rules: [
    "Cada puente se activa resolviendo su desafío.",
    "Puedes pedir pistas cuando quieras.",
    "Si te equivocas verás una explicación y podrás intentarlo otra vez.",
    "Si prefieres, toma la ruta alternativa: no pierdes nada.",
  ],
  tutorial: ["Lee el desafío del puente.", "Escribe o elige tu respuesta.", "Usa la lupa si necesitas una pista."],
  controls: { keyboard: ["Escribir respuesta + Enter", "H: pista", "Esc: pausa"], touch: ["Teclado numérico en pantalla", "Botón de pista"] },
  accessibility: ["Sin cronómetro", "Acepta coma decimal", "Texto ampliable y lectura en voz alta del enunciado (cuando esté disponible)"],
  difficulties: [1, 2, 3, 4, 5],
  create,
  step,
  result,
};
