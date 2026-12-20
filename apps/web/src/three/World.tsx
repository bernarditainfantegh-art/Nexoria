import { Instance, Instances } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { createRng } from "@nexoria/game-core";
import {
  BRIDGE,
  FLOATING_ISLANDS,
  HOUSES,
  ISLANDS,
  LANTERNS,
  LIBRARY,
  LIBRARY_PATH,
  PLATEAUS,
  PLAZA,
  TREE,
  WATER_LEVEL,
} from "../world/layout";
import { mat, PALETTE } from "./materials";
import { GreatTreeModel, LibraryModel } from "./Models";

/**
 * Plaza central de NEXORIA construida por código (piezas PROVISIONALES con
 * dirección de arte coherente: paleta turquesa/verde/coral/lavanda/arena,
 * formas redondeadas y luz cálida). Reemplazable por modelos finales GLB.
 */

// ------------------------------------------------------------------ cielo y luz

const skyVertex = /* glsl */ `
varying vec3 vPos;
void main() { vPos = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const skyFragment = /* glsl */ `
varying vec3 vPos;
uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
void main() {
  float h = normalize(vPos - cameraPosition).y;
  vec3 c = mix(horizon, mid, smoothstep(-0.05, 0.25, h));
  c = mix(c, top, smoothstep(0.25, 0.8, h));
  gl_FragColor = vec4(c, 1.0);
}`;

export function Sky() {
  const uniforms = useMemo(
    () => ({ top: { value: new THREE.Color("#2fb3c9") }, mid: { value: new THREE.Color("#8fdbe0") }, horizon: { value: new THREE.Color("#ffd8b5") } }),
    [],
  );
  return (
    <mesh scale={400} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
}

export function Lights({ shadows }: { shadows: boolean }) {
  // Luz de tarde dorada: sol cálido bajo, relleno durazno y cielo turquesa suave.
  return (
    <>
      <hemisphereLight args={["#ffe6c4", "#6fae98", 0.95]} />
      <directionalLight
        position={[38, 34, 30]}
        intensity={2.4}
        color="#ffd09a"
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-radius={6}
        shadow-blurSamples={12}
      />
      <directionalLight position={[-30, 18, -20]} intensity={0.45} color="#ffb9a0" />
      <fog attach="fog" args={["#ffdcbc", 70, 230]} />
    </>
  );
}

function Cloud({ position, scale = 1, speed = 0.3, still }: { position: [number, number, number]; scale?: number; speed?: number; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const puffs = useMemo(() => {
    const rng = createRng(`nube:${position.join(",")}`);
    return Array.from({ length: 7 }, (_, i) => ({ p: [(i - 3) * 2.2 + rng.next(), rng.next() * 1.6, rng.next() * 2 - 1] as [number, number, number], r: 2 + rng.next() * 1.8 }));
  }, [position]);
  useFrame((_, dt) => {
    if (still || !ref.current) return;
    ref.current.position.x += dt * speed;
    if (ref.current.position.x > 160) ref.current.position.x = -160;
  });
  return (
    <group ref={ref} position={position} scale={scale}>
      {puffs.map((p, i) => (
        <mesh key={i} position={p.p} material={mat("#ffffff", { roughness: 1, emissive: "#ffe9d6", emissiveIntensity: 0.35 })}>
          <sphereGeometry args={[p.r, 14, 10]} />
        </mesh>
      ))}
    </group>
  );
}

export function Clouds({ still }: { still: boolean }) {
  return (
    <>
      <Cloud position={[-70, 45, -110]} scale={2.2} still={still} />
      <Cloud position={[40, 55, -130]} scale={2.6} speed={0.2} still={still} />
      <Cloud position={[110, 38, -60]} scale={1.8} still={still} />
      <Cloud position={[-120, 30, -20]} scale={2} speed={0.25} still={still} />
      <Cloud position={[0, 62, -160]} scale={3} speed={0.15} still={still} />
      <Cloud position={[-30, 35, 120]} scale={2} still={still} />
    </>
  );
}

// ------------------------------------------------------------------ agua

const waterVertex = /* glsl */ `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const waterFragment = /* glsl */ `
varying vec3 vWorld;
uniform float time;
uniform vec3 islands[8];
uniform int islandCount;
#include <fog_pars_fragment>
void main() {
  float shore = 1e3;
  for (int i = 0; i < 8; i++) {
    if (i >= islandCount) break;
    shore = min(shore, length(vWorld.xz - islands[i].xy) - islands[i].z);
  }
  vec3 deep = vec3(0.05, 0.55, 0.66);
  vec3 shallow = vec3(0.45, 0.9, 0.85);
  vec3 c = mix(shallow, deep, smoothstep(0.0, 22.0, shore));
  float w1 = sin(vWorld.x * 1.3 + time * 0.9) * sin(vWorld.z * 1.1 - time * 0.7);
  float w2 = sin(vWorld.x * 2.3 - time * 1.4 + vWorld.z * 1.9);
  float sparkle = pow(max(0.0, w1 * w2), 12.0);
  float soft = 0.5 + 0.5 * sin(vWorld.x * 0.12 + vWorld.z * 0.09 + time * 0.3);
  c = mix(c, c * 1.08, soft);
  c += vec3(0.9, 1.0, 0.95) * sparkle * 0.45;
  float foam = smoothstep(2.2, 0.0, shore) * (0.6 + 0.4 * sin(shore * 3.0 - time * 2.0));
  c = mix(c, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.8);
  gl_FragColor = vec4(c, 1.0);
  #include <fog_fragment>
}`;

export function Water({ still }: { still: boolean }) {
  const uniforms = useMemo(() => {
    const isl = [
      new THREE.Vector3(ISLANDS.central.x, ISLANDS.central.z, ISLANDS.central.r + 1.5),
      new THREE.Vector3(ISLANDS.spawn.x, ISLANDS.spawn.z, ISLANDS.spawn.r + 1.2),
      ...PLATEAUS.map((p) => new THREE.Vector3(p.x, p.z, 0)),
    ];
    while (isl.length < 8) isl.push(new THREE.Vector3(9999, 9999, 0));
    return THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, islands: { value: isl }, islandCount: { value: 2 } }]);
  }, []);
  useFrame((_, dt) => {
    if (!still) uniforms.time!.value += dt;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER_LEVEL, 0]} receiveShadow>
      <planeGeometry args={[700, 700, 1, 1]} />
      <shaderMaterial vertexShader={waterVertex} fragmentShader={waterFragment} uniforms={uniforms} fog />
    </mesh>
  );
}

// ------------------------------------------------------------------ islas

function IslandBody({ x, z, r, depth = 7 }: { x: number; z: number; r: number; depth?: number }) {
  return (
    <group position={[x, 0, z]}>
      {/* roca */}
      <mesh receiveShadow castShadow material={mat("#a8968a")} position={[0, -depth / 2 - 0.25, 0]}>
        <cylinderGeometry args={[r + 0.3, r * 0.82, depth, 48, 3]} />
      </mesh>
      {/* playa */}
      <mesh receiveShadow material={mat(PALETTE.arena)} position={[0, WATER_LEVEL + 0.35, 0]}>
        <cylinderGeometry args={[r + 1.6, r + 2.4, 0.6, 48]} />
      </mesh>
      {/* pasto */}
      <mesh receiveShadow material={mat("#7cc576")} position={[0, -0.15, 0]}>
        <cylinderGeometry args={[r + 0.45, r + 0.35, 0.32, 48]} />
      </mesh>
    </group>
  );
}

function Plaza() {
  const rings = [3.2, 6, 8.6];
  return (
    <group position={[PLAZA.x, 0, PLAZA.z]}>
      <mesh receiveShadow material={mat(PALETTE.piedra)} position={[0, 0.03, 0]}>
        <cylinderGeometry args={[PLAZA.r, PLAZA.r + 0.2, 0.12, 64]} />
      </mesh>
      {rings.map((r) => (
        <mesh key={r} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.095, 0]} material={mat(PALETTE.piedraOscura)}>
          <ringGeometry args={[r - 0.08, r + 0.08, 64]} />
        </mesh>
      ))}
      {/* rosa de los vientos dorada */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]} material={mat(PALETTE.oro, { metalness: 0.35, roughness: 0.45 })}>
        <ringGeometry args={[2.4, 2.65, 64]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i * Math.PI) / 2]} position={[0, 0.105, 0]} material={mat(i % 2 ? "#d39a3a" : PALETTE.oro, { metalness: 0.35, roughness: 0.45 })}>
          <circleGeometry args={[2.3, 3, -Math.PI / 12, Math.PI / 6]} />
        </mesh>
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={`d${i}`} rotation={[-Math.PI / 2, 0, (i * Math.PI) / 2 + Math.PI / 4]} position={[0, 0.102, 0]} material={mat("#e9cf8f")}>
          <circleGeometry args={[1.4, 3, -Math.PI / 12, Math.PI / 6]} />
        </mesh>
      ))}
      {/* borde */}
      <mesh material={mat(PALETTE.piedraOscura)} position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[PLAZA.r - 0.35, PLAZA.r, 64]} />
      </mesh>
    </group>
  );
}

function PathToBridge() {
  // Camino empedrado desde la plaza hasta el puente.
  const len = ISLANDS.central.r - (PLAZA.z + PLAZA.r) + 1;
  return (
    <mesh receiveShadow material={mat(PALETTE.piedra)} position={[0, 0.04, PLAZA.z + PLAZA.r + len / 2 - 0.5]}>
      <boxGeometry args={[4.6, 0.1, len]} />
    </mesh>
  );
}

function LibraryPath() {
  return (
    <mesh receiveShadow material={mat(PALETTE.piedra)} position={[LIBRARY_PATH.x, 0.05, LIBRARY_PATH.z]}>
      <boxGeometry args={[LIBRARY_PATH.hx * 2, 0.1, LIBRARY_PATH.hz * 2]} />
    </mesh>
  );
}

// ------------------------------------------------------------------ puente

function bridgeY(z: number) {
  const t = (z - (BRIDGE.z - BRIDGE.hz)) / (2 * BRIDGE.hz);
  return BRIDGE.arch * Math.sin(Math.PI * Math.max(0, Math.min(1, t)));
}

function Bridge() {
  const segs = 24;
  const z0 = BRIDGE.z - BRIDGE.hz - 1;
  const z1 = BRIDGE.z + BRIDGE.hz + 1;
  const pieces = Array.from({ length: segs }, (_, i) => {
    const za = z0 + ((z1 - z0) * i) / segs;
    const zb = z0 + ((z1 - z0) * (i + 1)) / segs;
    const ya = bridgeY(za);
    const yb = bridgeY(zb);
    return { z: (za + zb) / 2, y: (ya + yb) / 2, len: Math.hypot(zb - za, yb - ya), tilt: Math.atan2(yb - ya, zb - za) };
  });
  return (
    <group>
      {pieces.map((p, i) => (
        <group key={i} position={[0, p.y, p.z]} rotation={[-p.tilt, 0, 0]}>
          <mesh receiveShadow castShadow material={mat(i % 2 ? PALETTE.piedra : "#efe4cf")} position={[0, -0.12, 0]}>
            <boxGeometry args={[BRIDGE.hx * 2, 0.32, p.len + 0.02]} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * (BRIDGE.hx - 0.15), 0, 0]}>
              <mesh castShadow material={mat(PALETTE.piedraOscura)} position={[0, 0.45, 0]}>
                <boxGeometry args={[0.28, 0.9, 0.22]} />
              </mesh>
              <mesh castShadow material={mat(PALETTE.piedra)} position={[0, 0.95, 0]}>
                <boxGeometry args={[0.36, 0.14, p.len + 0.02]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* arco inferior */}
      <mesh castShadow material={mat("#d9ccb4")} position={[0, -0.45 - BRIDGE.hz * 0.95, BRIDGE.z]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[BRIDGE.hz * 0.95, 0.55, 8, 48, Math.PI]} />
      </mesh>
    </group>
  );
}

function Lanterns() {
  return (
    <group>
      {LANTERNS.map((l, i) => {
        const y = l.z > 25 && l.z < 46 ? bridgeY(l.z) : 0;
        return (
          <group key={i} position={[l.x, y, l.z]}>
            <mesh castShadow material={mat("#4a3b32")} position={[0, 1.2, 0]}>
              <cylinderGeometry args={[0.07, 0.1, 2.4, 8]} />
            </mesh>
            <mesh material={mat(PALETTE.piedraOscura)} position={[0, 0.15, 0]}>
              <boxGeometry args={[0.5, 0.3, 0.5]} />
            </mesh>
            <mesh material={mat("#ffd98a", { emissive: "#ffb347", emissiveIntensity: 2.2 })} position={[0, 2.55, 0]}>
              <boxGeometry args={[0.36, 0.42, 0.36]} />
            </mesh>
            <mesh material={mat("#4a3b32")} position={[0, 2.85, 0]}>
              <coneGeometry args={[0.32, 0.28, 4]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ------------------------------------------------------------------ casas, mesetas y cascadas

function House({ x, z, rot, scale, roof, wall, y = 0 }: { x: number; z: number; rot: number; scale: number; roof: string; wall: string; y?: number }) {
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]} scale={scale}>
      <mesh castShadow receiveShadow material={mat(wall)} position={[0, 1.4, 0]}>
        <boxGeometry args={[3.4, 2.8, 3]} />
      </mesh>
      <mesh castShadow material={mat(roof)} position={[0, 3.55, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[2.85, 1.6, 4]} />
      </mesh>
      <mesh castShadow material={mat(wall)} position={[1, 3.5, -0.6]}>
        <boxGeometry args={[0.4, 1.4, 0.4]} />
      </mesh>
      <mesh material={mat("#6b4428")} position={[0, 0.8, 1.51]}>
        <boxGeometry args={[0.9, 1.6, 0.05]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mat("#ffe3a3", { emissive: "#ffb347", emissiveIntensity: 1.1 })} position={[s * 1.1, 1.8, 1.51]}>
          <planeGeometry args={[0.6, 0.6]} />
        </mesh>
      ))}
      <mesh material={mat("#e7a1c4")} position={[0, 1.15, 1.7]}>
        <boxGeometry args={[2.6, 0.25, 0.3]} />
      </mesh>
    </group>
  );
}

const waterfallFragment = /* glsl */ `
varying vec2 vUv;
uniform float time;
void main() {
  float stripes = sin(vUv.x * 40.0) * 0.5 + 0.5;
  float flow = fract(vUv.y * 3.0 + time * 1.2 + stripes * 0.3);
  vec3 c = mix(vec3(0.62, 0.93, 0.95), vec3(1.0), smoothstep(0.55, 1.0, flow));
  float alpha = 0.85 * smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
  gl_FragColor = vec4(c, alpha);
}`;
const uvVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function Waterfall({ position, rotation, height, width, still }: { position: [number, number, number]; rotation: number; height: number; width: number; still: boolean }) {
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  useFrame((_, dt) => {
    if (!still) uniforms.time.value -= dt;
  });
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, -height / 2, 0]}>
        <planeGeometry args={[width, height]} />
        <shaderMaterial vertexShader={uvVertex} fragmentShader={waterfallFragment} uniforms={uniforms} transparent side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[-0.4, 0, 0.4].map((dx, i) => (
        <mesh key={i} position={[dx * width, -height + 0.1, 0.4]} material={mat("#ffffff", { roughness: 1, emissive: "#eafcff", emissiveIntensity: 0.4 })}>
          <sphereGeometry args={[0.6 + i * 0.15, 10, 8]} />
        </mesh>
      ))}
    </group>
  );
}

function Plateaus({ still }: { still: boolean }) {
  return (
    <group>
      {PLATEAUS.map((p, i) => {
        // La cascada mira hacia fuera de la isla.
        const out = Math.atan2(p.x, p.z);
        const edgeX = p.x + Math.sin(out) * (p.r + 0.05);
        const edgeZ = p.z + Math.cos(out) * (p.r + 0.05);
        return (
          <group key={i}>
            <mesh castShadow receiveShadow material={mat("#b3a194")} position={[p.x, p.h / 2 - 0.5, p.z]}>
              <cylinderGeometry args={[p.r * 0.95, p.r * 1.08, p.h + 1, 20, 3]} />
            </mesh>
            <mesh receiveShadow material={mat("#86c97c")} position={[p.x, p.h, p.z]}>
              <cylinderGeometry args={[p.r * 0.98, p.r * 0.95, 0.35, 20]} />
            </mesh>
            <Waterfall position={[edgeX, p.h, edgeZ]} rotation={out} height={p.h - WATER_LEVEL} width={1.8} still={still} />
          </group>
        );
      })}
      {HOUSES.map((h, i) => {
        const plateau = PLATEAUS.find((p) => Math.hypot(p.x - h.x, p.z - h.z) < p.r);
        return <House key={i} {...h} y={plateau ? plateau.h + 0.15 : 0} />;
      })}
    </group>
  );
}

function FloatingIslands({ still }: { still: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((state) => {
    if (still) return;
    refs.current.forEach((g, i) => {
      if (g) g.position.y = FLOATING_ISLANDS[i]!.y + Math.sin(state.clock.elapsedTime * 0.4 + i) * 0.6;
    });
  });
  return (
    <group>
      {FLOATING_ISLANDS.map((f, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} position={[f.x, f.y, f.z]}>
          <mesh castShadow material={mat("#a8968a")} position={[0, -f.r * 0.6, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[f.r, f.r * 1.6, 12]} />
          </mesh>
          <mesh material={mat("#86c97c")} position={[0, 0.2, 0]}>
            <cylinderGeometry args={[f.r * 1.02, f.r, 0.5, 16]} />
          </mesh>
          {f.house && <House x={0} z={0} rot={i} scale={0.6} roof={i % 2 ? "#2a9d8f" : "#e07a5f"} wall="#f3e3c3" y={0.4} />}
          <Waterfall position={[f.r * 0.7, 0.2, f.r * 0.7]} rotation={Math.PI / 4} height={f.r * 2.2} width={0.7} still={still} />
        </group>
      ))}
    </group>
  );
}

// ------------------------------------------------------------------ vegetación

function Vegetation() {
  const { flowers, bushes, trees } = useMemo(() => {
    const rng = createRng("vegetacion");
    const free = (x: number, z: number) =>
      Math.hypot(x - PLAZA.x, z - PLAZA.z) > PLAZA.r + 1.4 &&
      Math.abs(x) > 3.4 &&
      Math.hypot(x - TREE.x, z - TREE.z) > 7.5 &&
      !(Math.abs(x - LIBRARY.x) < LIBRARY.hx + 2 && Math.abs(z - LIBRARY.z) < LIBRARY.hz + 3.2) &&
      // Camino a la biblioteca despejado (sin arbustos sobre las piedras).
      !(Math.abs(x - LIBRARY_PATH.x) < LIBRARY_PATH.hx + 1.4 && Math.abs(z - LIBRARY_PATH.z) < LIBRARY_PATH.hz + 1.6) &&
      PLATEAUS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 0.8);
    const flowers: { p: [number, number, number]; c: string; s: number }[] = [];
    const bushes: { p: [number, number, number]; s: number; c: string }[] = [];
    const trees: { p: [number, number, number]; s: number }[] = [];
    const flowerColors = ["#ff8fb8", "#f6a6d0", "#b79ce8", "#ffffff", "#ffb48f"];
    for (let i = 0; i < 900 && flowers.length < 260; i++) {
      const a = rng.next() * Math.PI * 2;
      const rad = 6 + Math.sqrt(rng.next()) * (ISLANDS.central.r - 6.5);
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (free(x, z)) flowers.push({ p: [x, 0.25, z], c: rng.pick(flowerColors), s: 0.16 + rng.next() * 0.14 });
    }
    for (let i = 0; i < 400 && bushes.length < 40; i++) {
      const a = rng.next() * Math.PI * 2;
      const rad = 12 + rng.next() * (ISLANDS.central.r - 13);
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (free(x, z)) bushes.push({ p: [x, 0.5, z], s: 0.7 + rng.next() * 0.7, c: rng.pick(["#5fae6b", "#6fbf73", "#4f9d63"]) });
    }
    for (let i = 0; i < 300 && trees.length < 14; i++) {
      const a = rng.next() * Math.PI * 2;
      const rad = 17 + rng.next() * 7;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (free(x, z) && z < 20) trees.push({ p: [x, 0, z], s: 0.8 + rng.next() * 0.6 });
    }
    // Spawn: flores alrededor.
    for (let i = 0; i < 60; i++) {
      const a = rng.next() * Math.PI * 2;
      const rad = 3.5 + rng.next() * 3.5;
      const x = ISLANDS.spawn.x + Math.cos(a) * rad;
      const z = ISLANDS.spawn.z + Math.sin(a) * rad;
      if (Math.abs(x) > 3.2) flowers.push({ p: [x, 0.15, z], c: rng.pick(flowerColors), s: 0.12 + rng.next() * 0.1 });
    }
    return { flowers, bushes, trees };
  }, []);
  return (
    <group>
      <Instances limit={flowers.length}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial roughness={0.7} />
        {flowers.map((f, i) => (
          <Instance key={i} position={f.p} scale={f.s} color={f.c} />
        ))}
      </Instances>
      <Instances limit={bushes.length} castShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.9} />
        {bushes.map((b, i) => (
          <Instance key={i} position={b.p} scale={b.s} color={b.c} />
        ))}
      </Instances>
      {trees.map((t, i) => (
        <group key={i} position={t.p} scale={t.s}>
          <mesh castShadow material={mat(PALETTE.corteza)} position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.2, 0.3, 2.4, 8]} />
          </mesh>
          <mesh castShadow material={mat(i % 3 ? "#5fae6b" : "#f2a7c3")} position={[0, 3.1, 0]}>
            <icosahedronGeometry args={[1.6, 1]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function World({ still = false, shadows = true }: { still?: boolean; shadows?: boolean }) {
  return (
    <group>
      <Sky />
      <Lights shadows={shadows} />
      <Clouds still={still} />
      <Water still={still} />
      <IslandBody {...ISLANDS.central} />
      <IslandBody {...ISLANDS.spawn} depth={5} />
      <Plaza />
      <PathToBridge />
      <Bridge />
      <Lanterns />
      <GreatTreeModel />
      <LibraryModel />
      <LibraryPath />
      <Plateaus still={still} />
      <FloatingIslands still={still} />
      <Vegetation />
    </group>
  );
}
