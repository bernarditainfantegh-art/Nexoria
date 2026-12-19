import { OBSTACLES, RECT_OBSTACLES, WALK_AREAS, type Circle, type RectObstacle, type WalkArea } from "./layout";

/**
 * Movimiento del jugador: lógica pura (sin Three.js) para poder probarla.
 * Gravedad, salto, colisión con obstáculos circulares y límites del área
 * caminable (no se puede caer al agua ni salir del mapa).
 */

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vy: number;
  facing: number;
  grounded: boolean;
  /** Velocidad horizontal efectiva (para animar caminar/correr). */
  speed: number;
}

export interface MoveInput {
  /** Dirección deseada en el plano, en coordenadas de mundo, longitud 0–1. */
  dx: number;
  dz: number;
  run: boolean;
  jump: boolean;
}

export const PLAYER_RADIUS = 0.45;
export const WALK_SPEED = 4.2;
export const RUN_SPEED = 7.5;
export const JUMP_SPEED = 6.5;
export const GRAVITY = -18;

function areaHeight(a: WalkArea, x: number, z: number): number | undefined {
  if (a.kind === "circle") {
    const d = Math.hypot(x - a.x, z - a.z);
    return d <= (a.r ?? 0) ? a.height : undefined;
  }
  const hx = a.hx ?? 0;
  const hz = a.hz ?? 0;
  if (Math.abs(x - a.x) > hx || Math.abs(z - a.z) > hz) return undefined;
  const t = (z - (a.z - hz)) / (2 * hz);
  return a.height + (a.arch ?? 0) * Math.sin(Math.PI * Math.max(0, Math.min(1, t)));
}

/** Altura del suelo en (x, z), o `undefined` si no es caminable. */
export function groundHeight(x: number, z: number, areas: readonly WalkArea[] = WALK_AREAS): number | undefined {
  let best: number | undefined;
  for (const a of areas) {
    const h = areaHeight(a, x, z);
    if (h !== undefined && (best === undefined || h > best)) best = h;
  }
  return best;
}

function blocked(x: number, z: number, obstacles: readonly Circle[], rects: readonly RectObstacle[]): boolean {
  return (
    obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + PLAYER_RADIUS) ||
    rects.some((r) => Math.abs(x - r.x) < r.hx + PLAYER_RADIUS && Math.abs(z - r.z) < r.hz + PLAYER_RADIUS)
  );
}

function walkable(x: number, z: number, areas: readonly WalkArea[], obstacles: readonly Circle[], rects: readonly RectObstacle[]): boolean {
  return groundHeight(x, z, areas) !== undefined && !blocked(x, z, obstacles, rects);
}

export function stepPlayer(
  p: PlayerState,
  input: MoveInput,
  dt: number,
  areas: readonly WalkArea[] = WALK_AREAS,
  obstacles: readonly Circle[] = OBSTACLES,
  rects: readonly RectObstacle[] = RECT_OBSTACLES,
): PlayerState {
  const step = Math.min(dt, 1 / 20); // evita saltos grandes si la pestaña se pausa
  const len = Math.hypot(input.dx, input.dz);
  const dirX = len > 1 ? input.dx / len : input.dx;
  const dirZ = len > 1 ? input.dz / len : input.dz;
  const mag = Math.min(1, len);
  const speed = (input.run ? RUN_SPEED : WALK_SPEED) * mag;

  let { x, z } = p;
  const nx = x + dirX * speed * step;
  const nz = z + dirZ * speed * step;
  // Deslizar contra bordes y obstáculos: probar el movimiento completo y luego cada eje.
  if (walkable(nx, nz, areas, obstacles, rects)) {
    x = nx;
    z = nz;
  } else if (walkable(nx, z, areas, obstacles, rects)) {
    x = nx;
  } else if (walkable(x, nz, areas, obstacles, rects)) {
    z = nz;
  }
  const moved = Math.hypot(x - p.x, z - p.z) / step;

  const ground = groundHeight(x, z, areas) ?? p.y;
  let vy = p.vy;
  let y = p.y;
  let grounded = p.grounded;
  if (grounded && input.jump) {
    vy = JUMP_SPEED;
    grounded = false;
  }
  if (!grounded) {
    vy += GRAVITY * step;
    y += vy * step;
    if (y <= ground) {
      y = ground;
      vy = 0;
      grounded = true;
    }
  } else {
    // Sigue el suelo (subir y bajar el arco del puente).
    if (ground < y - 0.35) {
      grounded = false;
    } else {
      y = ground;
    }
  }

  const facing = mag > 0.05 ? Math.atan2(dirX, dirZ) : p.facing;
  return { x, y, z, vy, facing, grounded, speed: moved };
}

/** Convierte la entrada de pantalla (adelante/derecha) a dirección de mundo según la cámara. */
export function cameraRelative(forward: number, right: number, cameraYaw: number): { dx: number; dz: number } {
  // Con yaw = 0 la cámara mira hacia −z (adelante = −z, derecha = +x).
  const sin = Math.sin(cameraYaw);
  const cos = Math.cos(cameraYaw);
  return { dx: right * cos - forward * sin, dz: -forward * cos - right * sin };
}

/** ¿Está el jugador dentro de un disparador circular? */
export function inTrigger(p: { x: number; z: number }, t: { x: number; z: number; r: number }): boolean {
  return Math.hypot(p.x - t.x, p.z - t.z) <= t.r;
}
