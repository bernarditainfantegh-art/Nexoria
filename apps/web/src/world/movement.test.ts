import { describe, expect, it } from "vitest";
import { BRIDGE, ISLANDS, LIBRARY, LIBRARY_EXIT, LIBRARY_TRIGGER, SPAWN, TREE } from "./layout";
import { cameraRelative, groundHeight, inTrigger, stepPlayer, type MoveInput, type PlayerState } from "./movement";

const start = (): PlayerState => ({ x: SPAWN.x, y: 0, z: SPAWN.z, vy: 0, facing: SPAWN.facing, grounded: true, speed: 0 });
const walk = (dx: number, dz: number, extra: Partial<MoveInput> = {}): MoveInput => ({ dx, dz, run: false, jump: false, ...extra });

function run(p: PlayerState, input: MoveInput, seconds: number): PlayerState {
  for (let t = 0; t < seconds; t += 1 / 60) p = stepPlayer(p, input, 1 / 60);
  return p;
}

describe("movimiento en la plaza", () => {
  it("el agua no es caminable y las islas sí", () => {
    expect(groundHeight(0, 0)).toBe(0);
    expect(groundHeight(60, 60)).toBeUndefined();
    expect(groundHeight(BRIDGE.x, BRIDGE.z)!).toBeGreaterThan(1);
  });

  it("desde el punto de aparición se cruza el puente hasta la plaza", () => {
    const p = run(start(), walk(0, -1), 8);
    expect(p.z).toBeLessThan(ISLANDS.central.r - 2);
    expect(p.y).toBeCloseTo(0, 5);
  });

  it("no se puede caer al agua: el jugador queda dentro del área", () => {
    const p = run(start(), walk(1, 0, { run: true }), 5);
    expect(groundHeight(p.x, p.z)).toBeDefined();
    expect(Math.hypot(p.x - ISLANDS.spawn.x, p.z - ISLANDS.spawn.z)).toBeLessThan(ISLANDS.spawn.r);
  });

  it("el tronco del gran árbol bloquea el paso", () => {
    let p: PlayerState = { ...start(), x: TREE.x, z: TREE.z + 8 };
    p = run(p, walk(0, -1), 5);
    expect(Math.hypot(p.x - TREE.x, p.z - TREE.z)).toBeGreaterThan(TREE.trunkR);
  });

  it("saltar sube y vuelve al suelo", () => {
    let p = stepPlayer(start(), walk(0, 0, { jump: true }), 1 / 60);
    expect(p.grounded).toBe(false);
    let maxY = 0;
    for (let i = 0; i < 120; i++) {
      p = stepPlayer(p, walk(0, 0), 1 / 60);
      maxY = Math.max(maxY, p.y);
    }
    expect(maxY).toBeGreaterThan(0.8);
    expect(p.grounded).toBe(true);
    expect(p.y).toBe(0);
  });

  it("correr es más rápido que caminar", () => {
    const a = run(start(), walk(0, -1), 1);
    const b = run(start(), walk(0, -1, { run: true }), 1);
    expect(start().z - b.z).toBeGreaterThan(start().z - a.z);
  });

  it("los controles siguen a la cámara", () => {
    const f = cameraRelative(1, 0, 0);
    expect(f.dx).toBeCloseTo(0);
    expect(f.dz).toBeCloseTo(-1);
    const r = cameraRelative(0, 1, Math.PI / 2);
    expect(r.dx).toBeCloseTo(0);
    expect(r.dz).toBeCloseTo(-1);
  });

  it("la biblioteca es sólida, su escalera es accesible y la salida queda fuera del disparador", () => {
    // Caminar hacia la fachada desde el frente: se detiene antes del muro.
    let p: PlayerState = { ...start(), x: LIBRARY.x, z: LIBRARY_TRIGGER.z + 2 };
    p = run(p, walk(0, -1), 4);
    expect(p.z).toBeGreaterThan(LIBRARY.z + LIBRARY.hz - 1);
    expect(inTrigger(p, LIBRARY_TRIGGER)).toBe(true);
    expect(groundHeight(LIBRARY_TRIGGER.x, LIBRARY_TRIGGER.z)).toBeDefined();
    expect(inTrigger(LIBRARY_EXIT, LIBRARY_TRIGGER)).toBe(false);
    expect(groundHeight(LIBRARY_EXIT.x, LIBRARY_EXIT.z)).toBeDefined();
  });
});
