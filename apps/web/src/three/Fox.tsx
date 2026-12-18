import { useFrame } from "@react-three/fiber";
import { useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { mat } from "./materials";

/**
 * Mascota inicial: zorrito de las islas (criatura original, pieza PROVISIONAL).
 * Sigue al jugador con calma; no enferma ni pierde progreso (sección 5).
 */
const BODY = "#f08a5d";
const CREAM = "#fff1e0";

export function FoxModel({ tailRef }: { tailRef?: MutableRefObject<THREE.Group | null> }) {
  return (
    <group>
      <mesh castShadow material={mat(BODY)} position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.2, 0.32, 6, 12]} />
      </mesh>
      <mesh material={mat(CREAM)} position={[0, 0.36, 0.14]}>
        <sphereGeometry args={[0.15, 12, 10]} />
      </mesh>
      {/* patas */}
      {[
        [0.11, 0.18],
        [-0.11, 0.18],
        [0.11, -0.18],
        [-0.11, -0.18],
      ].map(([x, z], i) => (
        <mesh key={i} castShadow material={mat(BODY)} position={[x!, 0.15, z!]}>
          <capsuleGeometry args={[0.055, 0.2, 4, 8]} />
        </mesh>
      ))}
      {/* cabeza */}
      <group position={[0, 0.72, 0.28]}>
        <mesh castShadow material={mat(BODY)}>
          <sphereGeometry args={[0.24, 20, 16]} />
        </mesh>
        <mesh material={mat(CREAM)} position={[0, -0.07, 0.17]} scale={[1, 0.75, 1.2]}>
          <sphereGeometry args={[0.13, 14, 10]} />
        </mesh>
        <mesh material={mat("#2b1d17")} position={[0, -0.03, 0.32]}>
          <sphereGeometry args={[0.035, 10, 8]} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh castShadow material={mat(BODY)} position={[s * 0.13, 0.22, -0.02]} rotation={[0, 0, -s * 0.35]}>
              <coneGeometry args={[0.09, 0.24, 8]} />
            </mesh>
            <mesh material={mat("#2b1d17")} position={[s * 0.09, 0.04, 0.2]}>
              <sphereGeometry args={[0.04, 10, 8]} />
            </mesh>
            <mesh material={mat("#ffffff")} position={[s * 0.085, 0.055, 0.235]}>
              <sphereGeometry args={[0.012, 6, 6]} />
            </mesh>
          </group>
        ))}
      </group>
      {/* pañuelo turquesa */}
      <mesh material={mat("#1f8f8a")} position={[0, 0.56, 0.2]} rotation={[Math.PI / 2 - 0.5, 0, 0]}>
        <torusGeometry args={[0.15, 0.045, 8, 16]} />
      </mesh>
      <mesh material={mat("#e2b552", { metalness: 0.4, roughness: 0.4 })} position={[0, 0.5, 0.34]}>
        <sphereGeometry args={[0.035, 8, 8]} />
      </mesh>
      {/* cola esponjosa */}
      <group ref={tailRef} position={[0, 0.5, -0.32]}>
        <mesh castShadow material={mat(BODY)} position={[0, 0.12, -0.2]} rotation={[-0.9, 0, 0]} scale={[1, 1.6, 1]}>
          <sphereGeometry args={[0.17, 14, 10]} />
        </mesh>
        <mesh material={mat(CREAM)} position={[0, 0.32, -0.42]}>
          <sphereGeometry args={[0.13, 12, 10]} />
        </mesh>
      </group>
    </group>
  );
}

export function FollowingFox({ target, still }: { target: MutableRefObject<{ x: number; y: number; z: number; facing: number }>; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group | null>(null);
  const pos = useRef(new THREE.Vector3(target.current.x + 1.2, 0, target.current.z + 1));
  useFrame((state, dt) => {
    const t = target.current;
    // Se ubica a un costado y un poco atrás del jugador.
    const side = new THREE.Vector3(Math.cos(t.facing), 0, -Math.sin(t.facing)).multiplyScalar(-1.1);
    const back = new THREE.Vector3(Math.sin(t.facing), 0, Math.cos(t.facing)).multiplyScalar(-0.9);
    const goal = new THREE.Vector3(t.x, t.y, t.z).add(side).add(back);
    const p = pos.current;
    const dist = p.distanceTo(goal);
    const k = 1 - Math.exp(-dt * (dist > 3 ? 6 : 3));
    const prev = p.clone();
    p.lerp(goal, k);
    const moving = prev.distanceTo(p) / Math.max(dt, 1e-3);
    if (ref.current) {
      ref.current.position.copy(p);
      const hop = moving > 0.6 && !still ? Math.abs(Math.sin(state.clock.elapsedTime * 10)) * 0.12 : 0;
      ref.current.position.y = p.y + hop;
      if (moving > 0.3) ref.current.rotation.y = Math.atan2(p.x - prev.x, p.z - prev.z);
      else ref.current.rotation.y = THREE.MathUtils.lerp(ref.current.rotation.y, t.facing, 0.02);
    }
    if (tail.current && !still) tail.current.rotation.y = Math.sin(state.clock.elapsedTime * 3) * 0.35;
  });
  return (
    <group ref={ref} scale={1.15}>
      <FoxModel tailRef={tail} />
    </group>
  );
}
