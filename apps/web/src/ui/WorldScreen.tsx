import { levelForXp, xpToReachLevel, type AvatarConfig, type Wallet } from "@nexoria/game-core";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { attachKeyboard, controls } from "../game/input";
import { PlayerRig } from "../game/PlayerRig";
import type { Settings } from "../state/save";
import { World } from "../three/World";
import { LoadingOverlay } from "./LoadingOverlay";
import { LIBRARY, LIBRARY_TRIGGER, PLAZA, TREE } from "../world/layout";
import { inTrigger } from "../world/movement";

/** Joystick virtual para pantallas táctiles. */
function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const update = (e: RPointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    const max = r.width / 2;
    let dx = e.clientX - (r.left + max);
    let dy = e.clientY - (r.top + max);
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob({ x: dx, y: dy });
    controls.stickX = dx / max;
    controls.stickY = dy / max;
    controls.stickRun = len > max * 0.95;
  };
  const end = () => {
    active.current = null;
    setKnob({ x: 0, y: 0 });
    controls.stickX = controls.stickY = 0;
    controls.stickRun = false;
  };
  return (
    <div
      ref={base}
      className="joystick"
      onPointerDown={(e) => {
        e.stopPropagation();
        active.current = e.pointerId;
        (e.target as Element).setPointerCapture?.(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => active.current === e.pointerId && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
      aria-hidden="true"
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}

function Coin() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#f2c14e" stroke="#b9852a" strokeWidth="2" />
      <path d="M12 6l1.6 3.6 3.9.4-2.9 2.6.8 3.9L12 14.6l-3.4 1.9.8-3.9-2.9-2.6 3.9-.4z" fill="#fff3c4" />
    </svg>
  );
}
function Crystal() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M12 2l7 7-7 13L5 9z" fill="#8fe3e0" stroke="#1f8f8a" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M5 9h14M12 2l-3 7 3 13 3-13z" fill="none" stroke="#1f8f8a" strokeWidth="1" />
    </svg>
  );
}

function hintFor(p: { x: number; z: number } | null): string {
  if (!p) return "Cruza el puente hacia la plaza";
  if (inTrigger(p, LIBRARY_TRIGGER)) return "La Biblioteca de Nexoria";
  if (Math.hypot(p.x - LIBRARY.x, p.z - LIBRARY.z) < 9) return "La Biblioteca: acércate a la escalera para entrar";
  if (Math.hypot(p.x - TREE.x, p.z - TREE.z) < 9) return "El Gran Árbol de Nexoria: aquí se abrirán los portales";
  if (Math.hypot(p.x - PLAZA.x, p.z - PLAZA.z) < PLAZA.r) return "Te damos la bienvenida a la Plaza Central. Explora libremente";
  if (p.z > 26) return "Cruza el puente hacia la plaza";
  return "Explora la isla";
}

export function WorldScreen({
  start,
  onEnterLibrary,
  avatar,
  alias,
  wallet,
  settings,
  onEditAvatar,
  onSettings,
  onExit,
}: {
  start?: { x: number; z: number; facing: number } | undefined;
  onEnterLibrary: () => void;
  avatar: AvatarConfig;
  alias: string;
  wallet: Wallet;
  settings: Settings;
  onEditAvatar: () => void;
  onSettings: (s: Settings) => void;
  onExit: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; z: number } | null>(null);
  const [isTouch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => attachKeyboard(), []);
  const nearLibrary = !!pos && inTrigger(pos, LIBRARY_TRIGGER);
  useEffect(() => {
    if (!nearLibrary || menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter" || e.code === "KeyF") onEnterLibrary();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nearLibrary, menuOpen, onEnterLibrary]);

  const level = levelForXp(wallet.xp);
  const into = wallet.xp - xpToReachLevel(level);
  const span = xpToReachLevel(level + 1) - xpToReachLevel(level);

  const onDown = (e: RPointerEvent) => {
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    controls.yawDelta -= (e.clientX - drag.current.x) * 0.006;
    controls.pitchDelta += (e.clientY - drag.current.y) * 0.004;
    drag.current.x = e.clientX;
    drag.current.y = e.clientY;
  };
  const onUp = () => (drag.current = null);

  return (
    <div className="screen world">
      <div
        className="world-stage"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => (controls.zoomDelta += e.deltaY * 0.005)}
      >
        <Canvas className="scene" shadows={settings.quality === "alta" ? "variance" : false} dpr={settings.quality === "alta" ? [1, 1.75] : [0.75, 1]} camera={{ fov: 55, near: 0.1, far: 800 }}>
          <Suspense fallback={null}>
            <World still={settings.reducedMotion} shadows={settings.quality === "alta"} />
            <PlayerRig avatar={avatar} still={settings.reducedMotion} {...(start ? { start } : {})} onMove={(p) => setPos({ x: p.x, z: p.z })} />
          </Suspense>
        </Canvas>
      </div>

      <LoadingOverlay label="Preparando la isla…" />

      <header className="hud-top">
        <button className="hud-player" onClick={onEditAvatar} aria-label="Editar mi avatar">
          <span className="hud-avatar" aria-hidden="true">{alias.slice(0, 1)}</span>
          <span className="hud-player-info">
            <span className="hud-alias">{alias}</span>
            <span className="hud-level">
              Nivel {level}
              <span className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={span} aria-valuenow={into}>
                <span style={{ width: `${(into / span) * 100}%` }} />
              </span>
            </span>
          </span>
        </button>
        <div className="hud-currencies">
          <span className="pill" title="Monedas"><Coin /> {wallet.balances.monedas}</span>
          <span className="pill" title="Cristales de conocimiento"><Crystal /> {wallet.balances.cristales}</span>
          <button className="round-btn small" onClick={() => setMenuOpen(true)} aria-label="Menú">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>
      </header>

      <div className="hud-hint" role="status">{hintFor(pos)}</div>

      {nearLibrary && (
        <button className="enter-prompt" onClick={onEnterLibrary}>
          Entrar a la biblioteca
          {!isTouch && <kbd>Enter</kbd>}
        </button>
      )}

      {isTouch ? (
        <>
          <Joystick />
          <button
            className="jump-btn"
            onPointerDown={(e) => {
              e.stopPropagation();
              controls.jumpPressed = true;
            }}
            aria-label="Saltar"
          >
            ⤒
          </button>
        </>
      ) : (
        <div className="hud-keys" aria-hidden="true">WASD/flechas: moverse · Shift: correr · Espacio: saltar · Q/E o arrastrar: cámara · rueda: zoom</div>
      )}

      {menuOpen && (
        <div className="modal-backdrop" onClick={() => setMenuOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Menú" onClick={(e) => e.stopPropagation()}>
            <h2 className="modal-title">Menú</h2>
            <button className="menu-item" onClick={onEditAvatar}>Editar mi avatar</button>
            <fieldset className="settings">
              <legend>Ajustes</legend>
              <label>
                <input type="checkbox" checked={settings.reducedMotion} onChange={(e) => onSettings({ ...settings, reducedMotion: e.target.checked })} />
                Reducir movimiento
              </label>
              <label>
                Tamaño de texto
                <select value={settings.textScale} onChange={(e) => onSettings({ ...settings, textScale: Number(e.target.value) as Settings["textScale"] })}>
                  <option value={1}>Normal</option>
                  <option value={1.15}>Grande</option>
                  <option value={1.3}>Muy grande</option>
                </select>
              </label>
              <label>
                Calidad gráfica
                <select value={settings.quality} onChange={(e) => onSettings({ ...settings, quality: e.target.value as Settings["quality"] })}>
                  <option value="alta">Alta</option>
                  <option value="reducida">Reducida (equipos modestos)</option>
                </select>
              </label>
            </fieldset>
            <button className="menu-item" onClick={onExit}>Volver a la portada</button>
            <button className="btn-primary" onClick={() => setMenuOpen(false)}>Seguir explorando</button>
          </div>
        </div>
      )}
    </div>
  );
}
