import type React from "react";
import { AVATAR_OPTIONS, generateAlias, randomAvatar, type AvatarConfig, type AvatarSlot, type ColorOption } from "@nexoria/game-core";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import * as THREE from "three";
import { Avatar } from "../three/Avatar";
import { GardenArch, Pedestal } from "../three/Pedestal";
import { Lights, Sky, Water } from "../three/World";

/**
 * Creador de avatar: vista previa 3D que gira 360° (botones o arrastre) y
 * pestañas de personalización. Ninguna opción depende del género ni se califica.
 */

type TabId = "rostro" | "ojos" | "pelo" | "ropa" | "calzado" | "extras";
const TABS: { id: TabId; label: string; icon: string; sections: { slot: AvatarSlot; title: string }[] }[] = [
  { id: "rostro", label: "Rostro", icon: "rostro", sections: [{ slot: "faceShape", title: "Forma" }, { slot: "skinTone", title: "Tono de piel" }] },
  { id: "ojos", label: "Ojos", icon: "ojos", sections: [{ slot: "eyes", title: "Forma" }, { slot: "eyeColor", title: "Color de ojos" }] },
  { id: "pelo", label: "Pelo", icon: "pelo", sections: [{ slot: "hairStyle", title: "Peinado" }, { slot: "hairColor", title: "Color de pelo" }] },
  { id: "ropa", label: "Ropa", icon: "ropa", sections: [{ slot: "top", title: "Arriba" }, { slot: "bottom", title: "Abajo" }] },
  { id: "calzado", label: "Calzado", icon: "calzado", sections: [{ slot: "shoes", title: "Calzado" }] },
  { id: "extras", label: "Extras", icon: "extras", sections: [{ slot: "extra", title: "Accesorio" }] },
];

function Turntable({ config, yaw, still }: { config: AvatarConfig; yaw: React.MutableRefObject<number>; still: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((state, dt) => {
    if (!g.current) return;
    g.current.rotation.y = THREE.MathUtils.lerp(g.current.rotation.y, yaw.current, Math.min(1, dt * 10));
    state.camera.lookAt(0, 1.0, 0);
  });
  return (
    <group ref={g}>
      <Avatar config={config} idleSway={!still} />
    </group>
  );
}

function TabIcon({ id }: { id: string }) {
  // Íconos propios en SVG (trazos simples, sin recursos externos).
  const paths: Record<string, React.JSX.Element> = {
    rostro: <><circle cx="12" cy="12" r="8" /><circle cx="9" cy="11" r="1" fill="currentColor" /><circle cx="15" cy="11" r="1" fill="currentColor" /><path d="M9 15c1.6 1.4 4.4 1.4 6 0" /></>,
    ojos: <><path d="M2 12c3-5 17-5 20 0-3 5-17 5-20 0z" /><circle cx="12" cy="12" r="3" /></>,
    pelo: <><path d="M5 14c0-6 3-9 7-9s7 3 7 9" /><path d="M5 14c1-3 3-4 5-4M19 14c-1-3-3-4-6-5" /></>,
    ropa: <path d="M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-2 3-4 3s-3-1-4-3z" />,
    calzado: <path d="M4 6v10h16v-2c0-2-2-3-5-3l-3-2V6z" />,
    extras: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  };
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[id]}
    </svg>
  );
}

export function AvatarCreator({
  initial,
  alias: initialAlias,
  firstTime,
  reducedMotion,
  onSave,
  onBack,
}: {
  initial: AvatarConfig;
  alias: string;
  firstTime: boolean;
  reducedMotion: boolean;
  onSave: (cfg: AvatarConfig, alias: string) => void;
  onBack?: () => void;
}) {
  const [cfg, setCfg] = useState<AvatarConfig>(initial);
  const [alias, setAlias] = useState(initialAlias);
  const [tab, setTab] = useState<TabId>("pelo");
  const yaw = useRef(0);
  const drag = useRef<{ x: number; id: number } | null>(null);

  const set = (slot: AvatarSlot, id: string) => setCfg((c) => ({ ...c, [slot]: id }) as AvatarConfig);
  const rotate = (d: number) => (yaw.current += d);
  const onDown = (e: RPointerEvent) => {
    drag.current = { x: e.clientX, id: e.pointerId };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: RPointerEvent) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    yaw.current += (e.clientX - drag.current.x) * 0.012;
    drag.current.x = e.clientX;
  };
  const onUp = () => (drag.current = null);
  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="screen creator">
      <div className="creator-stage" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <Canvas className="scene" shadows dpr={[1, 1.75]} camera={{ position: [0, 1.3, 4.6], fov: 40 }}>
          <Suspense fallback={null}>
            <Sky />
            <Lights shadows />
            <Water still={reducedMotion} />
            <GardenArch />
            <Pedestal />
            <Turntable config={cfg} yaw={yaw} still={reducedMotion} />
          </Suspense>
        </Canvas>
        <header className="creator-header">
          {onBack ? (
            <button className="round-btn" onClick={onBack} aria-label="Volver sin guardar">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
            </button>
          ) : (
            <span className="round-btn placeholder" />
          )}
          <h1 className="screen-title">Crea tu avatar</h1>
          <button className="round-btn" onClick={() => setCfg(initial)} aria-label="Deshacer cambios">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" /></svg>
          </button>
        </header>
        <button className="rotate-btn left" onClick={() => rotate(-Math.PI / 4)} aria-label="Girar a la izquierda">⟲</button>
        <button className="rotate-btn right" onClick={() => rotate(Math.PI / 4)} aria-label="Girar a la derecha">⟳</button>
        <div className="badge-360" aria-hidden="true">360°</div>
      </div>

      <section className="creator-panel" aria-label="Personalización">
        <nav className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? "tab active" : "tab"} onClick={() => setTab(t.id)}>
              <TabIcon id={t.icon} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        <div className="panel-body">
          {current.sections.map(({ slot, title }) => {
            const options = AVATAR_OPTIONS[slot] as readonly { id: string; label: string; hex?: string; accent?: string }[];
            const isColor = options.every((o) => "hex" in o);
            return (
              <div key={slot} className="option-section">
                <h2 className="section-title"><span className="flourish" />{title}<span className="flourish flip" /></h2>
                <div className={isColor ? "swatches" : "cards"}>
                  {options.map((o) => {
                    const selected = cfg[slot] === o.id;
                    return isColor ? (
                      <button
                        key={o.id}
                        className={selected ? "swatch selected" : "swatch"}
                        style={{ background: (o as ColorOption).accent ? `linear-gradient(135deg, ${o.hex} 55%, ${(o as ColorOption).accent} 56%)` : o.hex }}
                        onClick={() => set(slot, o.id)}
                        aria-label={o.label}
                        aria-pressed={selected}
                        title={o.label}
                      >
                        {selected && <span className="check" aria-hidden="true">✓</span>}
                      </button>
                    ) : (
                      <button key={o.id} className={selected ? "card selected" : "card"} onClick={() => set(slot, o.id)} aria-pressed={selected}>
                        {o.label}
                        {selected && <span className="check" aria-hidden="true">✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <div className="alias-row">
            <span>Tu nombre de aventura: <strong>{alias}</strong></span>
            <button className="btn-ghost" onClick={() => setAlias(generateAlias(Math.random))}>Otro nombre</button>
            <button className="btn-ghost" onClick={() => setCfg(randomAvatar(Math.random))}>Sorpréndeme</button>
          </div>
        </div>
        <button className="btn-primary btn-save" onClick={() => onSave(cfg, alias)}>
          <span aria-hidden="true">✓</span> {firstTime ? "Guardar y entrar" : "Guardar avatar"}
        </button>
      </section>
    </div>
  );
}
