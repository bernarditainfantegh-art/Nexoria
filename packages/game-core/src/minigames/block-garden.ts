import type { Difficulty } from "../adaptive/types.js";
import { createRng, hashSeed } from "../rng.js";
import type { GameResult, MinigameDefinition } from "./types.js";

/**
 * Jardín de Bloques — colocar figuras sobre una cuadrícula para completar filas y
 * columnas. Se juega por turnos, sin tiempo. Hay 3 figuras en la mano; al usar las
 * tres llegan otras tres. La partida termina cuando ninguna figura de la mano cabe
 * (ni rotándola) o cuando el jugador decide terminar.
 */

export type Cell = readonly [number, number];

export interface PieceShape {
  id: string;
  name: string;
  cells: Cell[];
}

/** Figuras propias del jardín (nombres y conjunto originales). */
export const GARDEN_PIECES: PieceShape[] = [
  { id: "semilla", name: "Semilla", cells: [[0, 0]] },
  { id: "brote", name: "Brote", cells: [[0, 0], [0, 1]] },
  { id: "tallo", name: "Tallo", cells: [[0, 0], [0, 1], [0, 2]] },
  { id: "rama", name: "Rama", cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { id: "hoja", name: "Hoja", cells: [[0, 0], [1, 0], [1, 1]] },
  { id: "petalo", name: "Pétalo", cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { id: "raiz", name: "Raíz", cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { id: "trebol", name: "Trébol", cells: [[0, 1], [1, 0], [1, 1], [1, 2]] },
  { id: "enredadera", name: "Enredadera", cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
  { id: "arbusto", name: "Arbusto", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
];

const BY_DIFFICULTY: Record<Difficulty, { pool: string[]; target: number; lines: number }> = {
  1: { pool: ["semilla", "brote", "tallo", "hoja", "petalo"], target: 120, lines: 3 },
  2: { pool: ["semilla", "brote", "tallo", "hoja", "petalo", "raiz"], target: 200, lines: 4 },
  3: { pool: ["brote", "tallo", "rama", "hoja", "petalo", "raiz", "trebol"], target: 300, lines: 5 },
  4: { pool: ["brote", "tallo", "rama", "hoja", "petalo", "raiz", "trebol", "enredadera"], target: 420, lines: 6 },
  5: { pool: ["tallo", "rama", "hoja", "petalo", "raiz", "trebol", "enredadera", "arbusto"], target: 560, lines: 8 },
};

export const GARDEN_SIZE = 8;

export interface GardenState {
  difficulty: Difficulty;
  seed: string;
  /** Contador de robos para que la secuencia de figuras sea determinista. */
  draws: number;
  grid: number[][]; // 0 vacío, 1 ocupado
  hand: (Cell[] | null)[];
  handIds: (string | null)[];
  score: number;
  linesCleared: number;
  bestCombo: number;
  placed: number;
  ended: boolean;
  phase: GameResult["phase"];
}

export type GardenInput =
  | { type: "colocar"; hand: number; row: number; col: number }
  | { type: "rotar"; hand: number }
  | { type: "terminar" };

function normalize(cells: readonly Cell[]): Cell[] {
  const minR = Math.min(...cells.map((c) => c[0]));
  const minC = Math.min(...cells.map((c) => c[1]));
  return cells.map(([r, c]) => [r - minR, c - minC] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

export function rotateCells(cells: readonly Cell[]): Cell[] {
  return normalize(cells.map(([r, c]) => [c, -r] as const));
}

export function fits(grid: number[][], cells: readonly Cell[], row: number, col: number): boolean {
  return cells.every(([r, c]) => {
    const rr = row + r;
    const cc = col + c;
    return rr >= 0 && cc >= 0 && rr < grid.length && cc < grid.length && grid[rr]![cc] === 0;
  });
}

function anyFit(grid: number[][], cells: readonly Cell[]): boolean {
  let shape = normalize(cells);
  for (let rot = 0; rot < 4; rot++) {
    for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid.length; c++) if (fits(grid, shape, r, c)) return true;
    shape = rotateCells(shape);
  }
  return false;
}

function drawHand(s: GardenState): void {
  const pool = BY_DIFFICULTY[s.difficulty].pool;
  for (let i = 0; i < 3; i++) {
    const rng = createRng(hashSeed(`garden:${s.seed}:${s.difficulty}:${s.draws}`));
    s.draws++;
    const pieceId = rng.pick(pool);
    const piece = GARDEN_PIECES.find((p) => p.id === pieceId)!;
    let cells = normalize(piece.cells);
    const rotations = rng.int(0, 3);
    for (let k = 0; k < rotations; k++) cells = rotateCells(cells);
    s.hand[i] = cells;
    s.handIds[i] = piece.id;
  }
}

function checkEnd(s: GardenState): void {
  const live = s.hand.filter((h): h is Cell[] => h !== null);
  if (live.length > 0 && !live.some((h) => anyFit(s.grid, h))) s.ended = true;
  if (s.ended) s.phase = s.score >= BY_DIFFICULTY[s.difficulty].target ? "victoria" : "fin";
}

function create(seed: string, difficulty: Difficulty): GardenState {
  const s: GardenState = {
    difficulty,
    seed,
    draws: 0,
    grid: Array.from({ length: GARDEN_SIZE }, () => Array<number>(GARDEN_SIZE).fill(0)),
    hand: [null, null, null],
    handIds: [null, null, null],
    score: 0,
    linesCleared: 0,
    bestCombo: 0,
    placed: 0,
    ended: false,
    phase: "jugando",
  };
  drawHand(s);
  return s;
}

function step(state: GardenState, input: GardenInput): GardenState {
  if (state.phase !== "jugando") return state;
  const s = structuredClone(state);
  if (input.type === "terminar") {
    s.ended = true;
    checkEnd(s);
    return s;
  }
  const cells = s.hand[input.hand];
  if (!cells) return state; // entrada inválida: se ignora sin efectos
  if (input.type === "rotar") {
    s.hand[input.hand] = rotateCells(cells);
    return s;
  }
  if (!fits(s.grid, cells, input.row, input.col)) return state;

  for (const [r, c] of cells) s.grid[input.row + r]![input.col + c] = 1;
  s.score += cells.length;
  s.placed++;
  s.hand[input.hand] = null;
  s.handIds[input.hand] = null;

  const fullRows = s.grid.map((row, i) => (row.every((v) => v === 1) ? i : -1)).filter((i) => i >= 0);
  const fullCols: number[] = [];
  for (let c = 0; c < GARDEN_SIZE; c++) if (s.grid.every((row) => row[c] === 1)) fullCols.push(c);
  const lines = fullRows.length + fullCols.length;
  if (lines > 0) {
    for (const r of fullRows) s.grid[r]!.fill(0);
    for (const c of fullCols) for (const row of s.grid) row[c] = 0;
    // Bonificación por estrategia: varias líneas a la vez valen más.
    s.score += 10 * GARDEN_SIZE * lines * lines;
    s.linesCleared += lines;
    s.bestCombo = Math.max(s.bestCombo, lines);
  }
  if (s.hand.every((h) => h === null)) drawHand(s);
  checkEnd(s);
  return s;
}

function result(s: GardenState): GameResult {
  const goal = BY_DIFFICULTY[s.difficulty];
  const objectives = [
    { id: "puntos", label: `Alcanzar ${goal.target} puntos`, met: s.score >= goal.target },
    { id: "lineas", label: `Completar ${goal.lines} líneas`, met: s.linesCleared >= goal.lines },
    { id: "combo", label: "Completar 2 líneas con una sola figura", met: s.bestCombo >= 2 },
  ];
  return {
    phase: s.phase,
    score: s.score,
    objectivesMet: objectives.filter((o) => o.met).length,
    objectivesTotal: objectives.length,
    objectives,
  };
}

export const blockGarden: MinigameDefinition<Record<string, never>, GardenState, GardenInput> = {
  id: "jardin-de-bloques",
  version: "1.0.0",
  name: "Jardín de Bloques",
  summary: "Planta figuras en la cuadrícula del jardín y completa filas y columnas.",
  modes: ["individual", "asincrono"],
  presentation: "2.5d",
  rules: [
    "Coloca cualquiera de las 3 figuras en un espacio libre. Puedes rotarlas.",
    "Una fila o columna llena florece y se libera; varias a la vez dan más puntos.",
    "Al usar las tres figuras llegan otras tres.",
    "La partida termina cuando ninguna figura cabe, o cuando decides terminar.",
  ],
  tutorial: ["Arrastra una figura a la cuadrícula.", "Toca la figura para rotarla.", "Llena una fila completa."],
  controls: {
    keyboard: ["1/2/3: elegir figura", "R: rotar", "Flechas: mover", "Enter: colocar", "Esc: pausa"],
    touch: ["Arrastrar y soltar", "Tocar figura para rotar"],
  },
  accessibility: ["Por turnos y sin tiempo", "Celdas ocupadas con textura además de color", "Juego completo con teclado"],
  difficulties: [1, 2, 3, 4, 5],
  defaultParams: {},
  create: (seed, difficulty) => create(seed, difficulty),
  step,
  result,
};
