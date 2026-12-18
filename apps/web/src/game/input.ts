/**
 * Estado de controles compartido entre teclado, joystick táctil y botones.
 * Teclado: WASD/flechas para moverse, Shift para correr, Espacio para saltar,
 * Q/E para girar la cámara. Táctil: joystick virtual, botón de salto y arrastre.
 */
export interface Controls {
  /** Joystick táctil: −1..1 */
  stickX: number;
  stickY: number;
  stickRun: boolean;
  jumpPressed: boolean;
  /** Giro de cámara acumulado desde arrastre (radianes) que la cámara consume. */
  yawDelta: number;
  pitchDelta: number;
  zoomDelta: number;
  keys: Set<string>;
}

export const controls: Controls = {
  stickX: 0,
  stickY: 0,
  stickRun: false,
  jumpPressed: false,
  yawDelta: 0,
  pitchDelta: 0,
  zoomDelta: 0,
  keys: new Set(),
};

const GAME_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight", "KeyQ", "KeyE"]);

export function attachKeyboard(target: Window = window): () => void {
  const down = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement && e.code === "Space") return;
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    if (e.code === "Space" && !controls.keys.has("Space")) controls.jumpPressed = true;
    controls.keys.add(e.code);
  };
  const up = (e: KeyboardEvent) => controls.keys.delete(e.code);
  const blur = () => controls.keys.clear();
  target.addEventListener("keydown", down);
  target.addEventListener("keyup", up);
  target.addEventListener("blur", blur);
  return () => {
    target.removeEventListener("keydown", down);
    target.removeEventListener("keyup", up);
    target.removeEventListener("blur", blur);
    controls.keys.clear();
  };
}

/** Lectura combinada: adelante/derecha en −1..1, correr y saltar (consume el salto). */
export function readMovement(): { forward: number; right: number; run: boolean; jump: boolean; turn: number } {
  const k = controls.keys;
  let forward = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
  let right = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
  if (forward === 0 && right === 0) {
    forward = -controls.stickY;
    right = controls.stickX;
  }
  const run = k.has("ShiftLeft") || k.has("ShiftRight") || controls.stickRun;
  const jump = controls.jumpPressed;
  controls.jumpPressed = false;
  const turn = (k.has("KeyE") ? 1 : 0) - (k.has("KeyQ") ? 1 : 0);
  return { forward, right, run, jump, turn };
}
