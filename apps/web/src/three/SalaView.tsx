import type { AvatarConfig } from "@nexoria/game-core";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useState } from "react";
import { LoadingOverlay } from "../ui/LoadingOverlay";
import { Avatar } from "./Avatar";
import { MODEL_URLS, usePaintedModel } from "./Models";

/**
 * Sala de lectura 3D EXPERIMENTAL (Sala.glb, 16,8 × 14,4 m, sin techo).
 * Se carga solo al abrirla. Por ahora no se camina dentro: la altura, los
 * obstáculos y las colisiones se verifican antes de habilitarlo. Las puertas
 * son decorativas.
 */

type Mode = "superior" | "interior";

const VIEWS: Record<Mode, { pos: [number, number, number]; target: [number, number, number]; minPolar: number; maxPolar: number; minDist: number; maxDist: number }> = {
  // Cámara superior inclinada: se ve la sala completa por el techo abierto.
  superior: { pos: [0, 15.5, 14.5], target: [0, 0.6, -0.5], minPolar: 0.45, maxPolar: 0.95, minDist: 12, maxDist: 24 },
  // A la altura de los ojos, desde la entrada.
  interior: { pos: [-4.2, 1.8, 6.4], target: [1.5, 1.1, -3], minPolar: 1.25, maxPolar: 1.62, minDist: 3, maxDist: 10.5 },
};

function Room() {
  const room = usePaintedModel(MODEL_URLS.sala);
  useEffect(() => {
    room.traverse((o) => {
      if ((o as { isMesh?: boolean }).isMesh) o.receiveShadow = true;
    });
  }, [room]);
  return <primitive object={room} />;
}

function CameraRig({ mode }: { mode: Mode }) {
  const { camera } = useThree();
  const v = VIEWS[mode];
  useEffect(() => {
    camera.position.set(...v.pos);
    camera.lookAt(...v.target);
  }, [camera, v]);
  return (
    <OrbitControls
      key={mode}
      target={v.target}
      enablePan={false}
      // Giro acotado: las caras traseras repiten la textura frontal.
      minAzimuthAngle={-0.55}
      maxAzimuthAngle={0.55}
      minPolarAngle={v.minPolar}
      maxPolarAngle={v.maxPolar}
      minDistance={v.minDist}
      maxDistance={v.maxDist}
      enableDamping
    />
  );
}

export default function SalaView({ avatar, onBack }: { avatar?: AvatarConfig; reducedMotion: boolean; onBack: () => void }) {
  const [mode, setMode] = useState<Mode>("superior");
  return (
    <div className="screen sala">
      <Canvas className="scene" shadows="variance" dpr={[1, 1.75]} camera={{ fov: 50, near: 0.1, far: 200 }}>
        <color attach="background" args={["#f3d9b4"]} />
        <fog attach="fog" args={["#f3d9b4", 30, 80]} />
        <hemisphereLight args={["#ffe9c9", "#8a6a4a", 1.0]} />
        <directionalLight
          position={[10, 18, 9]}
          intensity={2.2}
          color="#ffd39c"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-11}
          shadow-camera-right={11}
          shadow-camera-top={11}
          shadow-camera-bottom={-11}
          shadow-radius={6}
          shadow-blurSamples={12}
          shadow-bias={-0.0004}
        />
        <pointLight position={[0, 3.2, 0]} intensity={14} distance={12} color="#ffc27a" />
        <Suspense fallback={null}>
          <Room />
          {avatar && (
            <group position={[2.8, 0, 3.4]} rotation={[0, -0.5, 0]}>
              <Avatar config={avatar} />
            </group>
          )}
        </Suspense>
        <CameraRig mode={mode} />
      </Canvas>
      <LoadingOverlay label="Abriendo la sala…" />
      <header className="library-top">
        <button className="btn-ghost" onClick={onBack}>← Volver a la biblioteca</button>
        <h1 className="library-title">Sala de lectura · experimental</h1>
        <div className="seg" role="group" aria-label="Vista">
          <button className={mode === "superior" ? "on" : ""} aria-pressed={mode === "superior"} onClick={() => setMode("superior")}>Desde arriba</button>
          <button className={mode === "interior" ? "on" : ""} aria-pressed={mode === "interior"} onClick={() => setMode("interior")}>Dentro</button>
        </div>
      </header>
      <p className="hud-hint">Vista de prueba: aún no se camina dentro de la sala. Arrastra para mirar un poco alrededor.</p>
    </div>
  );
}
