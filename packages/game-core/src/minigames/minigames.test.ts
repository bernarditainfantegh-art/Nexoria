import { describe, expect, it } from "vitest";
import { createWallet, grantReward } from "../economy/wallet.js";
import { blockGarden, fits, rotateCells, type GardenInput, type GardenState } from "./block-garden.js";
import { mathExpedition, type ExpeditionChallenge } from "./math-expedition.js";
import { listMinigames } from "./registry.js";
import {
  finishSession,
  pauseSession,
  replay,
  restartSession,
  resumeSession,
  sessionInput,
  sessionRewardRequest,
  startSession,
  validateClaim,
} from "./session.js";
import { skyCurrents, type SkyInput, type SkyState } from "./sky-currents.js";

/** Piloto automático simple: sube si está bajo el próximo arco. */
function autopilot(s: SkyState): SkyInput {
  const target = s.rings[s.nextRing]?.y ?? 15;
  return { lift: s.y < target - 0.3 || s.vy < -6, ticks: 1 };
}

function playSky(seed: string, d: 1 | 2 | 3 | 4 | 5, pilot: (s: SkyState) => SkyInput) {
  let session = startSession(skyCurrents, "s1", seed, d, {});
  for (let i = 0; i < 20_000 && session.status === "activa"; i++) session = sessionInput(skyCurrents, session, pilot(session.state));
  return session;
}

describe("registro", () => {
  it("solo contiene los tres juegos del Hito 1, con reglas, tutorial y controles", () => {
    const games = listMinigames();
    expect(games.map((g) => g.id).sort()).toEqual(["corrientes-del-cielo", "expedicion-matematica", "jardin-de-bloques"]);
    for (const g of games) {
      expect(g.rules.length).toBeGreaterThan(0);
      expect(g.tutorial.length).toBeGreaterThan(0);
      expect(g.controls.keyboard.length).toBeGreaterThan(0);
      expect(g.controls.touch.length).toBeGreaterThan(0);
    }
  });
});

describe("Corrientes del Cielo", () => {
  it("es determinista por semilla", () => {
    expect(skyCurrents.create("a", 3, {})).toEqual(skyCurrents.create("a", 3, {}));
    expect(skyCurrents.create("a", 3, {}).rings).not.toEqual(skyCurrents.create("b", 3, {}).rings);
  });

  it("un buen vuelo llega a la meta atravesando arcos (victoria)", () => {
    for (const d of [1, 3, 5] as const) {
      const s = playSky(`v${d}`, d, autopilot);
      const r = skyCurrents.result(s.state);
      expect(r.phase).toBe("victoria");
      expect(r.objectivesMet).toBeGreaterThanOrEqual(2);
      expect(s.status).toBe("terminada");
    }
  });

  it("sin impulso el planeador cae y pierde las 3 plumas (fin)", () => {
    const s = playSky("x", 1, () => ({ lift: false, ticks: 1 }));
    expect(s.state.feathers).toBe(0);
    expect(skyCurrents.result(s.state).phase).toBe("fin");
  });

  it("el servidor valida repitiendo entradas y detecta puntuaciones falsas", () => {
    const s = playSky("val", 2, autopilot);
    const score = skyCurrents.result(s.state).score;
    const claim = { gameId: s.gameId, gameVersion: s.gameVersion, seed: s.seed, difficulty: s.difficulty, params: {}, inputs: s.inputs, claimedScore: score };
    expect(validateClaim(skyCurrents, claim).valid).toBe(true);
    expect(validateClaim(skyCurrents, { ...claim, claimedScore: score + 500 }).valid).toBe(false);
  });

  it("pausa ignora entradas y reanudar continúa", () => {
    let s = startSession(skyCurrents, "p", "p", 1, {});
    s = sessionInput(skyCurrents, s, { lift: true, ticks: 10 });
    const paused = pauseSession(s);
    expect(sessionInput(skyCurrents, paused, { lift: true, ticks: 10 }).state).toEqual(paused.state);
    expect(sessionInput(skyCurrents, resumeSession(paused), { lift: true, ticks: 10 }).state.tick).toBe(20);
  });
});

describe("Jardín de Bloques", () => {
  it("rotar cuatro veces devuelve la figura original", () => {
    const cells = [[0, 0], [1, 0], [2, 0], [2, 1]] as const;
    let r = rotateCells(cells);
    for (let i = 0; i < 3; i++) r = rotateCells(r);
    expect(r).toEqual(rotateCells(rotateCells(rotateCells(rotateCells(cells)))));
    expect(r).toEqual([...cells].map((c) => [c[0], c[1]]));
  });

  it("rechaza colocaciones fuera de la cuadrícula o sobre celdas ocupadas", () => {
    const s0 = blockGarden.create("g", 1, {});
    const outside = blockGarden.step(s0, { type: "colocar", hand: 0, row: 7, col: 7 });
    // Si la figura es más grande que 1 celda, no cabe en la esquina; si cabe, debe ocuparla.
    const cells = s0.hand[0]!;
    expect(outside === s0).toBe(!fits(s0.grid, cells, 7, 7));
  });

  it("completar una fila la libera y suma la bonificación", () => {
    const s: GardenState = blockGarden.create("fila", 1, {});
    s.grid[0] = [1, 1, 1, 1, 1, 1, 1, 0];
    s.hand[0] = [[0, 0]];
    const after = blockGarden.step(s, { type: "colocar", hand: 0, row: 0, col: 7 });
    expect(after.grid[0]!.every((v) => v === 0)).toBe(true);
    expect(after.linesCleared).toBe(1);
    expect(after.score).toBe(1 + 80);
  });

  it("una partida completa termina cuando nada cabe y es reproducible", () => {
    let s = startSession(blockGarden, "g1", "partida", 2, {});
    const inputs: GardenInput[] = [];
    for (let guard = 0; guard < 500 && s.status === "activa"; guard++) {
      let moved = false;
      outer: for (let h = 0; h < 3; h++) {
        const cells = s.state.hand[h];
        if (!cells) continue;
        for (let r = 0; r < 8; r++)
          for (let c = 0; c < 8; c++)
            if (fits(s.state.grid, cells, r, c)) {
              const inp: GardenInput = { type: "colocar", hand: h, row: r, col: c };
              inputs.push(inp);
              s = sessionInput(blockGarden, s, inp);
              moved = true;
              break outer;
            }
      }
      if (!moved) {
        // Nada cabe sin rotar: probar rotaciones.
        const inp: GardenInput = { type: "rotar", hand: s.state.hand.findIndex((h) => h !== null) };
        inputs.push(inp);
        s = sessionInput(blockGarden, s, inp);
      }
    }
    expect(s.status).toBe("terminada");
    expect(["victoria", "fin"]).toContain(blockGarden.result(s.state).phase);
    expect(replay(blockGarden, "partida", 2, {}, inputs)).toEqual(s.state);
  });

  it("terminar voluntariamente cierra la partida con lo logrado", () => {
    let s = startSession(blockGarden, "g2", "x", 1, {});
    s = sessionInput(blockGarden, s, { type: "terminar" });
    expect(s.status).toBe("terminada");
  });
});

describe("Expedición Matemática", () => {
  const challenges: ExpeditionChallenge[] = [
    { itemId: "i1", skillId: "mat.a", difficulty: 2, prompt: "¿3 + 4?", answer: { type: "numerica", value: 7 }, hints: ["Cuenta desde 3"], explanation: "3 + 4 = 7" },
    { itemId: "i2", skillId: "mat.a", difficulty: 2, prompt: "¿0,5 + 0,25?", answer: { type: "numerica", value: 0.75, misconceptions: { "0.3": "suma_decimales_como_enteros" } }, hints: ["Alinea las comas"], explanation: "0,50 + 0,25 = 0,75" },
    { itemId: "i3", skillId: "mat.b", difficulty: 3, prompt: "¿1/2 de 10?", answer: { type: "numerica", value: 5 }, hints: [], explanation: "10 ÷ 2 = 5" },
  ];

  it("recorre acierto autónomo, error + reintento con ayuda y guía tras dos errores", () => {
    let s = startSession(mathExpedition, "e1", "seed", 2, { challenges });
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "7" } });
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "0,3" } });
    expect(s.state.feedback?.kind).toBe("error");
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "0,75" } });
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "4" } });
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "6" } });
    expect(s.status).toBe("terminada");
    expect(s.state.bridges.map((b) => b.status)).toEqual(["autonomo", "con_ayuda", "guiado"]);
    expect(s.state.attempts.map((a) => a.outcome)).toEqual(["acierto_autonomo", "error", "acierto_con_ayuda", "error", "error"]);
    expect(s.state.attempts[1]!.misconceptionId).toBe("suma_decimales_como_enteros");
    const r = mathExpedition.result(s.state);
    expect(r.objectivesMet).toBe(3);
  });

  it("omitir no cuenta como error y una respuesta ilegible no se califica", () => {
    let s = startSession(mathExpedition, "e2", "seed", 2, { challenges });
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "siete" } });
    expect(s.state.attempts).toHaveLength(0);
    expect(s.state.feedback?.kind).toBe("no_calificable");
    s = sessionInput(mathExpedition, s, { type: "omitir" });
    expect(s.state.attempts[0]!.outcome).toBe("omision");
    expect(s.state.bridges[0]!.status).toBe("omitido");
  });

  it("una pista convierte el acierto en 'con ayuda'", () => {
    let s = startSession(mathExpedition, "e3", "seed", 2, { challenges });
    s = sessionInput(mathExpedition, s, { type: "pista" });
    s = sessionInput(mathExpedition, s, { type: "responder", response: { type: "numerica", text: "7" } });
    expect(s.state.attempts[0]!.outcome).toBe("acierto_con_ayuda");
  });
});

describe("ciclo completo con recompensa", () => {
  it("una sesión terminada paga una vez; reiniciar abandona la anterior sin premio", () => {
    let s = startSession(blockGarden, "r1", "x", 1, {});
    const { abandoned, fresh } = restartSession(blockGarden, s, "r2");
    const abandonedReq = sessionRewardRequest(blockGarden, abandoned);
    expect(abandonedReq.request.type === "minijuego" && abandonedReq.request.validParticipation).toBe(false);

    s = sessionInput(blockGarden, fresh, { type: "colocar", hand: 0, row: 0, col: 0 });
    s = finishSession(s);
    const { txId, request } = sessionRewardRequest(blockGarden, s);
    const w = createWallet("p1", []);
    const r1 = grantReward(w, txId, request, "2026-12-18T15:00:00Z");
    if (!r1.ok) throw new Error(r1.error);
    expect(r1.wallet.balances.monedas).toBeGreaterThanOrEqual(10);
    const r2 = grantReward(r1.wallet, txId, request, "2026-12-18T15:00:00Z");
    expect(r2.ok && r2.duplicate).toBe(true);
  });
});
