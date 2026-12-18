import type { Difficulty } from "../adaptive/types.js";
import { createRng } from "../rng.js";
import type { GameResult, MinigameDefinition } from "./types.js";

/**
 * Corrientes del Cielo — atravesar arcos flotantes con un planeador.
 * Simulación lógica en un plano lateral (x avanza, y es altura) con paso fijo;
 * el renderer 3D dibuja este estado. Gravedad, impulso ascendente, arcos de
 * precisión y nubes de tormenta como obstáculos desde dificultad 3.
 * Chocar cuesta una pluma y el planeador rebota; sin plumas la partida termina.
 */

export const SKY_TICK_SECONDS = 1 / 30;
export const SKY_CEILING = 30;
const START_Y = 15;
const RECOVER_Y = 12;

export interface SkyRing {
  x: number;
  y: number;
  radius: number;
}
export interface SkyCloud {
  x: number;
  /** Rango vertical que bloquea. */
  yMin: number;
  yMax: number;
}

export interface SkyState {
  difficulty: Difficulty;
  tick: number;
  x: number;
  y: number;
  vy: number;
  speed: number;
  feathers: number;
  rings: SkyRing[];
  clouds: SkyCloud[];
  trackLength: number;
  /** Índice del próximo arco por evaluar. */
  nextRing: number;
  nextCloud: number;
  passed: number;
  precisionPoints: number;
  bumps: number;
  phase: GameResult["phase"];
}

/** Entrada por lote de ticks: mantener (o no) el impulso durante `ticks` pasos. */
export interface SkyInput {
  lift: boolean;
  ticks: number;
}

const PARAMS: Record<Difficulty, { rings: number; radius: number; speed: number; clouds: number; spacing: number }> = {
  1: { rings: 8, radius: 4.5, speed: 8, clouds: 0, spacing: 26 },
  2: { rings: 10, radius: 4, speed: 9, clouds: 0, spacing: 24 },
  3: { rings: 12, radius: 3.5, speed: 10, clouds: 3, spacing: 24 },
  4: { rings: 14, radius: 3, speed: 11, clouds: 5, spacing: 22 },
  5: { rings: 16, radius: 2.5, speed: 12, clouds: 7, spacing: 22 },
};
const GRAVITY = -14;
const LIFT = 30;
const MAX_VY = 12;

function create(seed: string, difficulty: Difficulty): SkyState {
  const p = PARAMS[difficulty];
  const rng = createRng(`sky:${seed}:${difficulty}`);
  const rings: SkyRing[] = [];
  let prevY = START_Y;
  for (let i = 0; i < p.rings; i++) {
    // Cambios de altura acotados para que todo arco sea alcanzable.
    const y = Math.max(5, Math.min(25, prevY + rng.int(-6, 6)));
    rings.push({ x: 40 + i * p.spacing, y, radius: p.radius });
    prevY = y;
  }
  const clouds: SkyCloud[] = [];
  for (let i = 0; i < p.clouds; i++) {
    // Nube entre dos arcos, dejando libre la franja entre ambos.
    const idx = rng.int(1, p.rings - 1);
    const a = rings[idx - 1]!;
    const b = rings[idx]!;
    const free = (a.y + b.y) / 2;
    const above = rng.next() < 0.5;
    const cloud: SkyCloud = above
      ? { x: (a.x + b.x) / 2, yMin: free + p.radius + 3, yMax: SKY_CEILING }
      : { x: (a.x + b.x) / 2, yMin: 0, yMax: free - p.radius - 3 };
    if (cloud.yMax > cloud.yMin && !clouds.some((c) => c.x === cloud.x)) clouds.push(cloud);
  }
  clouds.sort((u, v) => u.x - v.x);
  return {
    difficulty,
    tick: 0,
    x: 0,
    y: START_Y,
    vy: 0,
    speed: p.speed,
    feathers: 3,
    rings,
    clouds,
    trackLength: rings[rings.length - 1]!.x + 30,
    nextRing: 0,
    nextCloud: 0,
    passed: 0,
    precisionPoints: 0,
    bumps: 0,
    phase: "jugando",
  };
}

function bump(s: SkyState): void {
  s.feathers -= 1;
  s.bumps += 1;
  s.y = RECOVER_Y;
  s.vy = 0;
  if (s.feathers <= 0) s.phase = "fin";
}

function tickOnce(s: SkyState, lift: boolean): void {
  const dt = SKY_TICK_SECONDS;
  s.vy = Math.max(-MAX_VY, Math.min(MAX_VY, s.vy + (GRAVITY + (lift ? LIFT : 0)) * dt));
  const prevX = s.x;
  s.x += s.speed * dt;
  s.y += s.vy * dt;
  if (s.y >= SKY_CEILING) {
    s.y = SKY_CEILING;
    s.vy = Math.min(0, s.vy);
  }
  if (s.y <= 0) {
    bump(s);
    if (s.phase !== "jugando") return;
  }
  while (s.nextCloud < s.clouds.length && s.clouds[s.nextCloud]!.x <= s.x) {
    const c = s.clouds[s.nextCloud]!;
    if (c.x > prevX && s.y >= c.yMin && s.y <= c.yMax) {
      bump(s);
      if (s.phase !== "jugando") return;
    }
    s.nextCloud++;
  }
  while (s.nextRing < s.rings.length && s.rings[s.nextRing]!.x <= s.x) {
    const r = s.rings[s.nextRing]!;
    const dist = Math.abs(s.y - r.y);
    if (dist <= r.radius) {
      s.passed += 1;
      s.precisionPoints += Math.round(50 * (1 - dist / r.radius));
    }
    s.nextRing++;
  }
  s.tick++;
  if (s.x >= s.trackLength) s.phase = "victoria";
}

function step(state: SkyState, input: SkyInput): SkyState {
  if (state.phase !== "jugando") return state;
  const ticks = Math.max(0, Math.min(600, Math.floor(input.ticks)));
  const s = structuredClone(state);
  for (let i = 0; i < ticks && s.phase === "jugando"; i++) tickOnce(s, !!input.lift);
  return s;
}

function result(s: SkyState): GameResult {
  const total = s.rings.length;
  const objectives = [
    { id: "meta", label: "Llegar a la meta", met: s.phase === "victoria" },
    { id: "arcos60", label: "Atravesar al menos 60% de los arcos", met: s.passed >= Math.ceil(total * 0.6) },
    { id: "todos", label: "Atravesar todos los arcos", met: s.passed === total },
  ];
  return {
    phase: s.phase,
    score: s.passed * 100 + s.precisionPoints,
    objectivesMet: objectives.filter((o) => o.met).length,
    objectivesTotal: objectives.length,
    objectives,
  };
}

export const skyCurrents: MinigameDefinition<Record<string, never>, SkyState, SkyInput> = {
  id: "corrientes-del-cielo",
  version: "1.0.0",
  name: "Corrientes del Cielo",
  summary: "Planea entre arcos flotantes aprovechando las corrientes de aire.",
  modes: ["individual", "asincrono"],
  presentation: "3d",
  rules: [
    "El planeador avanza solo; mantén el impulso para subir y suéltalo para bajar.",
    "Atraviesa los arcos: más cerca del centro, más puntos de precisión.",
    "Las nubes de tormenta y el suelo te hacen perder una pluma. Tienes 3.",
    "Llega a la meta para completar el recorrido.",
  ],
  tutorial: ["Mantén pulsado para subir.", "Suelta para descender.", "Apunta al centro de cada arco."],
  controls: { keyboard: ["Espacio / Flecha arriba / W: impulso", "Esc: pausa"], touch: ["Mantener el botón de impulso", "Botón de pausa"] },
  accessibility: [
    "Arcos más grandes en dificultad 1–2",
    "Sin límite de tiempo: la velocidad es constante y no hay cronómetro",
    "Arcos y nubes se distinguen por forma, no solo por color",
  ],
  difficulties: [1, 2, 3, 4, 5],
  defaultParams: {},
  create: (seed, difficulty) => create(seed, difficulty),
  step,
  result,
};
