import { avatarOption, type AvatarConfig } from "@nexoria/game-core";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { mat, PALETTE } from "./materials";

/**
 * Avatar modular original construido por código (pieza PROVISIONAL hasta tener
 * modelos finales). Proporciones de aventura estilizada: cabeza grande, formas
 * redondeadas. Todas las prendas comparten el mismo "rig" (grupos con pivotes en
 * hombros y caderas) para que ninguna atraviese a otra.
 */

export interface AvatarMotion {
  speed: number;
  grounded: boolean;
}

const R = 0.36; // radio de la cabeza
const HEAD_Y = 1.5;

const TOPS: Record<string, { color: string; trim: string; hood?: string; shortSleeve?: boolean; inner?: string }> = {
  "chaqueta-exploradora": { color: "#1f4e5a", trim: PALETTE.oro, hood: "#e86f4f", inner: "#f3e6cf" },
  "blusa-lavanda": { color: "#b39ddb", trim: PALETTE.oro, inner: "#f3e6cf" },
  "poleron-coral": { color: "#ef7f62", trim: "#ffd6c4", hood: "#ef7f62" },
  "polera-ola": { color: "#36b5b0", trim: "#ffffff", shortSleeve: true },
};
const BOTTOMS: Record<string, { color: string; short?: boolean; pockets?: boolean }> = {
  "cargo-arena": { color: "#e9d8b4", pockets: true },
  "jeans-turquesa": { color: "#3c8f9a" },
  "short-verde": { color: "#6aa56a", short: true, pockets: true },
};
const SHOES: Record<string, { color: string; sole: string; lace?: string; sandal?: boolean }> = {
  "botas-trekking": { color: "#2b4a52", sole: "#efe3cc", lace: "#f08a3c" },
  "zapatillas-lavanda": { color: "#a98fd8", sole: "#ffffff", lace: "#ffffff" },
  sandalias: { color: "#8a5a3b", sole: "#d8b98f", sandal: true },
};

function Capsule({ r, len, color, ...rest }: { r: number; len: number; color: string } & ThreeElements["mesh"]) {
  return (
    <mesh castShadow material={mat(color)} {...rest}>
      <capsuleGeometry args={[r, len, 6, 12]} />
    </mesh>
  );
}

function Ball({ r, color, seg = 16, ...rest }: { r: number; color: string; seg?: number } & ThreeElements["mesh"]) {
  return (
    <mesh castShadow material={mat(color)} {...rest}>
      <sphereGeometry args={[r, seg, Math.max(8, Math.round(seg * 0.75))]} />
    </mesh>
  );
}

/** Puntos repartidos sobre la parte superior y trasera de la cabeza (pelo rizado, mechones). */
function scalpPoints(n: number, seed: number, minY = -0.1): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  while (pts.length < n) {
    const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    if (v.lengthSq() > 1 || v.lengthSq() < 0.01) continue;
    v.normalize();
    if (v.y < minY) continue;
    if (v.z > 0.55 && v.y < 0.45) continue; // deja libre la cara
    pts.push(v);
  }
  return pts;
}

// Precalculados una vez (deterministas): sin hooks condicionales al cambiar de peinado.
const CURLS = scalpPoints(34, 7, -0.35);
const TUFTS = scalpPoints(16, 3, 0.15);
const WAVES = Array.from({ length: 12 }, (_, i) => ({ x: (i % 3) * 0.2 - 0.2, y: -0.1 - Math.floor(i / 3) * 0.15, z: -0.22 - (i % 2) * 0.03 }));

function Hair({ style, color, accent }: { style: string; color: string; accent?: string }) {
  const tuftColor = (i: number) => (accent && i % 4 === 1 ? accent : color);
  const cap = (
    <mesh castShadow material={mat(color)} rotation={[-0.35, 0, 0]} position={[0, 0.02, -0.01]}>
      <sphereGeometry args={[R * 1.08, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
    </mesh>
  );
  // Melena trasera: casco abierto por delante.
  const shell = (len: number, scale = 1.12) => (
    <mesh castShadow position={[0, 0.02, -0.02]} scale={[scale, 1, scale]}>
      <sphereGeometry args={[R * 1.06, 28, 20, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0.15, Math.PI * len]} />
      <meshStandardMaterial color={color} roughness={0.8} side={THREE.DoubleSide} />
    </mesh>
  );

  switch (style) {
    case "rizos": {
      const pts = CURLS;
      return (
        <group>
          {cap}
          {pts.map((p, i) => (
            <Ball key={i} r={0.1} seg={10} color={tuftColor(i)} position={p.clone().multiplyScalar(R * 1.08).toArray()} />
          ))}
        </group>
      );
    }
    case "melena":
      return (
        <group>
          {cap}
          {shell(0.62)}
          <Ball r={0.13} color={color} position={[0.2, 0.2, 0.22]} scale={[1.2, 0.6, 0.8]} />
          <Ball r={0.13} color={color} position={[-0.12, 0.25, 0.24]} scale={[1.4, 0.55, 0.8]} />
        </group>
      );
    case "mono":
      return (
        <group>
          {cap}
          <Ball r={0.17} color={color} position={[0, R * 1.0, -R * 0.25]} />
          <Ball r={0.11} color={color} position={[0.05, R * 1.25, -R * 0.2]} />
          {/* mechones sueltos */}
          <Capsule r={0.035} len={0.18} color={color} position={[R * 0.82, -0.05, 0.14]} rotation={[0, 0, 0.2]} />
          <Capsule r={0.035} len={0.18} color={color} position={[-R * 0.82, -0.05, 0.14]} rotation={[0, 0, -0.2]} />
          <Ball r={0.12} color={color} position={[0.1, 0.22, 0.25]} scale={[1.5, 0.5, 0.8]} />
        </group>
      );
    case "ondas-largas": {
      const waves = WAVES;
      return (
        <group>
          {cap}
          {shell(0.7, 1.14)}
          {waves.map((w, i) => (
            <Ball key={i} r={0.12} seg={12} color={tuftColor(i)} position={[w.x * 1.4, w.y, w.z]} scale={[1, 1.1, 0.8]} />
          ))}
          <Ball r={0.13} color={color} position={[-0.1, 0.24, 0.24]} scale={[1.6, 0.55, 0.8]} />
        </group>
      );
    }
    case "trenzas":
      return (
        <group>
          {cap}
          <Ball r={0.13} color={color} position={[0.05, 0.24, 0.24]} scale={[1.7, 0.5, 0.8]} />
          {[-1, 1].map((side) => (
            <group key={side}>
              {Array.from({ length: 6 }, (_, i) => (
                <Ball key={i} r={0.075 - i * 0.004} seg={10} color={color} position={[side * (R * 0.82 + i * 0.01), -0.08 - i * 0.11, 0.04 + i * 0.03]} />
              ))}
              <mesh material={mat(PALETTE.oro, { metalness: 0.4, roughness: 0.4 })} position={[side * (R * 0.86), -0.72, 0.21]}>
                <torusGeometry args={[0.05, 0.018, 8, 16]} />
              </mesh>
            </group>
          ))}
        </group>
      );
    case "rapado-lados":
      return (
        <group>
          <Ball r={R * 0.75} color={color} position={[0, R * 0.62, -0.02]} scale={[0.75, 0.6, 1.25]} />
          <Ball r={0.12} color={accent ?? color} position={[0, R * 0.78, R * 0.6]} scale={[0.9, 0.7, 1]} />
          <mesh material={mat(color, { transparent: true, opacity: 0.35 })} rotation={[-0.35, 0, 0]}>
            <sphereGeometry args={[R * 1.02, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          </mesh>
        </group>
      );
    case "corto-despeinado":
    default: {
      const pts = TUFTS;
      return (
        <group>
          {cap}
          {pts.map((p, i) => {
            const pos = p.clone().multiplyScalar(R * 1.06);
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p);
            return (
              <mesh key={i} castShadow material={mat(tuftColor(i))} position={pos.toArray()} quaternion={q}>
                <coneGeometry args={[0.09, 0.2, 8]} />
              </mesh>
            );
          })}
          {/* flequillo */}
          <Ball r={0.11} color={color} position={[0.12, 0.22, 0.26]} scale={[1.5, 0.55, 0.8]} rotation={[0, 0, -0.3]} />
          <Ball r={0.1} color={accent ?? color} position={[-0.1, 0.25, 0.25]} scale={[1.4, 0.5, 0.8]} rotation={[0, 0, 0.35]} />
        </group>
      );
    }
  }
}

function Eyes({ kind, iris }: { kind: string; iris: string }) {
  const scale: [number, number, number] = kind === "almendrados" ? [1.25, 0.85, 0.55] : kind === "alegres" ? [1.05, 0.82, 0.55] : [1, 1.15, 0.55];
  return (
    <group position={[0, -0.02, R * 0.86]}>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.135, 0, 0]}>
          <Ball r={0.07} color="#ffffff" scale={scale} seg={14} />
          <Ball r={0.05} color={iris} scale={scale} position={[0, -0.005, 0.03]} seg={14} />
          <Ball r={0.026} color="#1b1414" position={[0, -0.005, 0.052]} seg={10} />
          <Ball r={0.013} color="#ffffff" position={[0.018, 0.018, 0.062]} seg={8} />
          {kind === "alegres" && (
            <mesh position={[0, 0.06, 0.03]} rotation={[0, 0, Math.PI]} material={mat("#3a2a22")}>
              <torusGeometry args={[0.055, 0.009, 6, 12, Math.PI]} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

function Head({ cfg }: { cfg: AvatarConfig }) {
  const skin = avatarOption("skinTone", cfg.skinTone).hex;
  const hair = avatarOption("hairColor", cfg.hairColor);
  const iris = avatarOption("eyeColor", cfg.eyeColor).hex;
  const shape: [number, number, number] = cfg.faceShape === "ovalada" ? [0.95, 1.08, 0.97] : cfg.faceShape === "corazon" ? [1.04, 0.98, 0.98] : [1, 1, 1];
  return (
    <group position={[0, HEAD_Y, 0]}>
      <Ball r={R} color={skin} scale={shape} seg={32} />
      {cfg.faceShape === "corazon" && <Ball r={R * 0.55} color={skin} position={[0, -R * 0.55, R * 0.25]} scale={[1, 0.7, 0.9]} />}
      {/* orejas */}
      <Ball r={0.07} color={skin} position={[R * 0.97, -0.03, 0]} scale={[0.6, 1, 0.9]} />
      <Ball r={0.07} color={skin} position={[-R * 0.97, -0.03, 0]} scale={[0.6, 1, 0.9]} />
      <Eyes kind={cfg.eyes} iris={iris} />
      {/* cejas */}
      {[-1, 1].map((s) => (
        <Capsule key={s} r={0.014} len={0.07} color={hair.hex} position={[s * 0.135, 0.1, R * 0.9]} rotation={[0, 0, Math.PI / 2 + s * 0.12]} />
      ))}
      <Ball r={0.028} color={skin} position={[0, -0.08, R * 0.98]} />
      <mesh position={[0, -0.15, R * 0.9]} rotation={[0.2, 0, Math.PI]} material={mat("#7a3b32")}>
        <torusGeometry args={[0.06, 0.013, 8, 16, Math.PI]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.22, -0.09, R * 0.8]} rotation={[0, s * 0.5, 0]} material={mat("#f29a9a", { transparent: true, opacity: 0.45 })}>
          <circleGeometry args={[0.05, 16]} />
        </mesh>
      ))}
      <Hair style={cfg.hairStyle} color={hair.hex} {...("accent" in hair && hair.accent ? { accent: hair.accent } : {})} />
    </group>
  );
}

export function Avatar({ config, motion, idleSway = true }: { config: AvatarConfig; motion?: MutableRefObject<AvatarMotion>; idleSway?: boolean }) {
  const top = TOPS[config.top] ?? TOPS["chaqueta-exploradora"]!;
  const bottom = BOTTOMS[config.bottom] ?? BOTTOMS["cargo-arena"]!;
  const shoes = SHOES[config.shoes] ?? SHOES["botas-trekking"]!;
  const skin = avatarOption("skinTone", config.skinTone).hex;

  const body = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const phase = useRef(0);

  useFrame((state, dt) => {
    const m = motion?.current ?? { speed: 0, grounded: true };
    const speed = m.speed;
    phase.current += dt * (3 + speed * 1.6);
    const amp = Math.min(1, speed / 7.5) * 0.9;
    const swing = Math.sin(phase.current) * amp;
    const airborne = !m.grounded;
    if (legL.current && legR.current && armL.current && armR.current && body.current) {
      legL.current.rotation.x = airborne ? -0.5 : swing;
      legR.current.rotation.x = airborne ? 0.3 : -swing;
      armL.current.rotation.x = airborne ? -2.4 : -swing * 0.9;
      armR.current.rotation.x = airborne ? -2.4 : swing * 0.9;
      armL.current.rotation.z = airborne ? 0.3 : 0.12;
      armR.current.rotation.z = airborne ? -0.3 : -0.12;
      const t = state.clock.elapsedTime;
      const bob = speed > 0.2 ? Math.abs(Math.sin(phase.current)) * 0.05 * amp : idleSway ? Math.sin(t * 2) * 0.012 : 0;
      body.current.position.y = bob;
      body.current.rotation.x = Math.min(0.18, speed * 0.02);
    }
  });

  const legLen = bottom.short ? 0.16 : 0.34;
  return (
    <group ref={body}>
      {/* piernas (pivote en la cadera) */}
      {[
        { ref: legL, x: 0.12 },
        { ref: legR, x: -0.12 },
      ].map(({ ref, x }) => (
        <group key={x} ref={ref} position={[x, 0.62, 0]}>
          <Capsule r={0.105} len={legLen} color={bottom.color} position={[0, -0.04 - legLen / 2, 0]} />
          {bottom.short && <Capsule r={0.075} len={0.22} color={skin} position={[0, -0.36, 0]} />}
          {bottom.pockets && !bottom.short && (
            <mesh castShadow material={mat(bottom.color, { roughness: 0.9 })} position={[x > 0 ? 0.09 : -0.09, -0.2, 0.01]}>
              <boxGeometry args={[0.05, 0.13, 0.12]} />
            </mesh>
          )}
          {!bottom.short && <Capsule r={0.112} len={0.02} color={bottom.color} position={[0, -0.46, 0]} />}
          {/* calzado */}
          <group position={[0, -0.56, 0.04]}>
            {shoes.sandal ? (
              <>
                <Ball r={0.085} color={skin} position={[0, 0.0, 0.02]} scale={[1, 0.8, 1.5]} />
                <mesh material={mat(shoes.sole)} position={[0, -0.05, 0.03]}>
                  <boxGeometry args={[0.17, 0.04, 0.3]} />
                </mesh>
                <mesh material={mat(shoes.color)} position={[0, 0.0, 0.06]}>
                  <boxGeometry args={[0.18, 0.03, 0.05]} />
                </mesh>
              </>
            ) : (
              <>
                <mesh castShadow material={mat(shoes.color)} position={[0, 0.02, 0.03]}>
                  <capsuleGeometry args={[0.1, 0.14, 6, 12]} />
                </mesh>
                <mesh castShadow material={mat(shoes.sole)} position={[0, -0.05, 0.05]}>
                  <boxGeometry args={[0.21, 0.05, 0.34]} />
                </mesh>
                {shoes.lace && (
                  <mesh material={mat(shoes.lace)} position={[0, 0.07, 0.13]} rotation={[0.6, 0, 0]}>
                    <boxGeometry args={[0.1, 0.02, 0.08]} />
                  </mesh>
                )}
              </>
            )}
          </group>
        </group>
      ))}

      {/* torso */}
      <Capsule r={0.23} len={0.28} color={top.color} position={[0, 0.88, 0]} />
      <Capsule r={0.215} len={0.04} color={bottom.color} position={[0, 0.66, 0]} />
      {top.inner && <Capsule r={0.07} len={0.26} color={top.inner} position={[0, 0.9, 0.18]} />}
      {/* cinturón */}
      <mesh material={mat("#6b4428")} position={[0, 0.7, 0]}>
        <torusGeometry args={[0.225, 0.025, 8, 24]} />
      </mesh>
      {top.hood && (
        <mesh castShadow material={mat(top.hood)} position={[0, 1.16, -0.05]} rotation={[Math.PI / 2 + 0.3, 0, 0]}>
          <torusGeometry args={[0.17, 0.07, 10, 20]} />
        </mesh>
      )}
      {/* emblema de hoja */}
      <mesh material={mat(top.trim, { metalness: 0.3, roughness: 0.5 })} position={[-0.12, 0.98, 0.215]} rotation={[0, 0, 0.6]}>
        <sphereGeometry args={[0.035, 10, 8]} />
      </mesh>
      {config.extra === "brujula" && (
        <group position={[0.09, 0.82, 0.225]}>
          <mesh material={mat(PALETTE.oro, { metalness: 0.5, roughness: 0.35 })} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.025, 20]} />
          </mesh>
          <mesh material={mat("#fdf6e3")} position={[0, 0, 0.014]}>
            <circleGeometry args={[0.042, 20]} />
          </mesh>
        </group>
      )}
      {config.extra === "mochila-coral" && (
        <group position={[0, 0.92, -0.25]}>
          <mesh castShadow material={mat("#e5735a")}>
            <boxGeometry args={[0.36, 0.42, 0.18]} />
          </mesh>
          <mesh castShadow material={mat("#e5735a")} position={[0, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}>
            <capsuleGeometry args={[0.09, 0.18, 4, 10]} />
          </mesh>
          <mesh material={mat("#c95a44")} position={[0, -0.04, 0.1]}>
            <boxGeometry args={[0.26, 0.16, 0.05]} />
          </mesh>
          <mesh material={mat("#7de3d8", { emissive: "#43d1c4", emissiveIntensity: 0.8 })} position={[0.2, -0.12, 0.04]}>
            <sphereGeometry args={[0.05, 12, 10]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={mat("#6b4428")} position={[s * 0.12, 0.05, 0.2]}>
              <boxGeometry args={[0.045, 0.42, 0.03]} />
            </mesh>
          ))}
        </group>
      )}

      {/* brazos (pivote en el hombro) */}
      {[
        { ref: armL, x: 0.3 },
        { ref: armR, x: -0.3 },
      ].map(({ ref, x }) => (
        <group key={x} ref={ref} position={[x, 1.08, 0]}>
          <Capsule r={0.08} len={top.shortSleeve ? 0.1 : 0.3} color={top.color} position={[0, top.shortSleeve ? -0.1 : -0.18, 0]} />
          {top.shortSleeve && <Capsule r={0.065} len={0.2} color={skin} position={[0, -0.27, 0]} />}
          {!top.shortSleeve && (
            <mesh material={mat(top.trim)} position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.075, 0.018, 6, 16]} />
            </mesh>
          )}
          <Ball r={0.075} color={skin} position={[0, -0.43, 0.01]} />
        </group>
      ))}

      <Capsule r={0.07} len={0.06} color={skin} position={[0, 1.18, 0]} />
      <Head cfg={config} />
    </group>
  );
}
