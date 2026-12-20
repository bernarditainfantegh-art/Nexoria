import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense } from "react";
import { World } from "../three/World";
import { FoxModel } from "../three/Fox";
import { Avatar } from "../three/Avatar";
import { DEFAULT_AVATAR, type AvatarConfig } from "@nexoria/game-core";
import { SPAWN } from "../world/layout";

/** Cámara de presentación: mira la plaza desde el puente y se mece lentamente. */
function ShowcaseCamera({ still }: { still: boolean }) {
  useFrame((state) => {
    const t = still ? 0 : state.clock.elapsedTime * 0.08;
    const cam = state.camera;
    cam.position.set(0.4 + Math.sin(t) * 1.2, 2.3, SPAWN.z + 6.2);
    cam.lookAt(0, 4.2, -14);
  });
  return null;
}

export function TitleScreen({ onPlay, avatar, reducedMotion, hasSave }: { onPlay: () => void; avatar?: AvatarConfig; reducedMotion: boolean; hasSave: boolean }) {
  return (
    <div className="screen title-screen">
      <Canvas className="scene" shadows dpr={[1, 1.75]} camera={{ fov: 55, near: 0.1, far: 800 }}>
        <Suspense fallback={null}>
          <World still={reducedMotion} />
          <group position={[-0.3, 0, SPAWN.z - 1.2]} rotation={[0, Math.PI + 0.6, 0]}>
            <Avatar config={avatar ?? DEFAULT_AVATAR} idleSway={!reducedMotion} />
          </group>
          <group position={[0.75, 0, SPAWN.z - 1.5]} rotation={[0, -2.2, 0]} scale={1.1}>
            <FoxModel />
          </group>
          <ShowcaseCamera still={reducedMotion} />
        </Suspense>
      </Canvas>
      <div className="title-overlay">
        <h1 className="logo" aria-label="Nexoria">
          <span className="logo-leaf" aria-hidden="true" />
          NEX<span className="logo-o">O</span>RIA
        </h1>
        <div className="title-actions">
          <button className="btn-primary btn-play" onClick={onPlay} autoFocus>
            <span className="play-icon" aria-hidden="true" />
            {hasSave ? "Jugar" : "Comenzar"}
          </button>
          <p className="demo-note">Demo local · tu progreso se guarda solo en este dispositivo</p>
        </div>
      </div>
    </div>
  );
}
