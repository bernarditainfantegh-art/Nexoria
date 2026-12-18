import { mat, PALETTE } from "./materials";
import * as THREE from "three";

/** Pedestal con rosa de los vientos y arco con glicinias para el creador de avatar. */
export function Pedestal() {
  return (
    <group>
      <mesh receiveShadow material={mat("#efe6d8", { roughness: 0.4 })} position={[0, -0.12, 0]}>
        <cylinderGeometry args={[1.25, 1.35, 0.24, 48]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} material={mat(PALETTE.oro, { metalness: 0.5, roughness: 0.35 })}>
        <ringGeometry args={[1.0, 1.08, 48]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i * Math.PI) / 2]} position={[0, 0.006, 0]} material={mat(PALETTE.oro, { metalness: 0.5, roughness: 0.35 })}>
          <circleGeometry args={[0.9, 3, -Math.PI / 14, Math.PI / 7]} />
        </mesh>
      ))}
      <mesh position={[0, -0.12, 0]} material={mat(PALETTE.oro, { metalness: 0.5, roughness: 0.35 })}>
        <torusGeometry args={[1.3, 0.025, 8, 64]} />
      </mesh>
    </group>
  );
}

export function GardenArch() {
  const wisteria = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 25) * Math.PI;
    return { x: Math.cos(a) * 2.1, y: 2.7 + Math.sin(a) * 1.5, c: i % 3 ? "#b79ce8" : "#d9c6f5" };
  });
  return (
    <group position={[0, -0.24, -1.6]}>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.1, 0, 0]}>
          <mesh castShadow material={mat("#f2ead9", { roughness: 0.5 })} position={[0, 1.35, 0]}>
            <cylinderGeometry args={[0.24, 0.3, 2.7, 16]} />
          </mesh>
          <mesh material={mat(PALETTE.oro, { metalness: 0.4, roughness: 0.4 })} position={[0, 2.65, 0]}>
            <boxGeometry args={[0.8, 0.14, 0.8]} />
          </mesh>
          <mesh material={mat(PALETTE.turquesaOscuro)} position={[s * -0.4, 2.1, 0.32]}>
            <planeGeometry args={[0.3, 0.75]} />
            <meshStandardMaterial color={PALETTE.turquesaOscuro} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <mesh material={mat("#f2ead9", { roughness: 0.5 })} position={[0, 2.7, 0]}>
        <torusGeometry args={[2.1, 0.2, 10, 40, Math.PI]} />
      </mesh>
      {wisteria.map((w, i) => (
        <group key={i} position={[w.x, w.y, 0.3]}>
          {[0, 1, 2].map((j) => (
            <mesh key={j} material={mat(w.c)} position={[0, -j * 0.22, 0]} scale={1 - j * 0.2}>
              <sphereGeometry args={[0.2, 10, 8]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
