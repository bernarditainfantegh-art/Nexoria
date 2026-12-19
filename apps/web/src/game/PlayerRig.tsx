import type { AvatarConfig } from "@nexoria/game-core";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { Avatar, type AvatarMotion } from "../three/Avatar";
import { FollowingFox } from "../three/Fox";
import { OBSTACLES, RECT_OBSTACLES, SPAWN } from "../world/layout";
import { cameraRelative, stepPlayer, type PlayerState } from "../world/movement";
import { controls, readMovement } from "./input";

/**
 * Jugador en tercera persona: integra controles, movimiento, animación del
 * avatar, la mascota que lo sigue y una cámara con zoom y anti-colisión.
 */
/** Giro de cámara limitado: los modelos solo tienen pintada la fachada (ver Models.tsx). */
export const CAMERA_YAW_LIMIT = 0.6;

export function PlayerRig({
  avatar,
  still,
  onMove,
  start = SPAWN,
}: {
  avatar: AvatarConfig;
  still: boolean;
  onMove?: (p: PlayerState) => void;
  start?: { x: number; z: number; facing: number };
}) {
  const { camera } = useThree();
  const group = useRef<THREE.Group>(null);
  const player = useRef<PlayerState>({ x: start.x, y: 0, z: start.z, vy: 0, facing: start.facing, grounded: true, speed: 0 });
  const motion = useRef<AvatarMotion>({ speed: 0, grounded: true });
  const cam = useRef({ yaw: 0, pitch: 0.24, dist: 7.5 });
  const smoothed = useRef(new THREE.Vector3(start.x, 3, start.z + 7.5));
  const frames = useRef(0);

  useFrame((_, dt) => {
    const m = readMovement();
    const c = cam.current;
    c.yaw = THREE.MathUtils.clamp(c.yaw + controls.yawDelta + m.turn * dt * 1.6, -CAMERA_YAW_LIMIT, CAMERA_YAW_LIMIT);
    c.pitch = THREE.MathUtils.clamp(c.pitch + controls.pitchDelta, 0.08, 1.0);
    c.dist = THREE.MathUtils.clamp(c.dist + controls.zoomDelta, 4, 13);
    controls.yawDelta = 0;
    controls.pitchDelta = 0;
    controls.zoomDelta = 0;

    const dir = cameraRelative(m.forward, m.right, c.yaw);
    const next = stepPlayer(player.current, { dx: dir.dx, dz: dir.dz, run: m.run, jump: m.jump }, dt);
    player.current = next;
    motion.current.speed = next.speed;
    motion.current.grounded = next.grounded;

    if (group.current) {
      group.current.position.set(next.x, next.y, next.z);
      const cur = group.current.rotation.y;
      let delta = next.facing - cur;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      group.current.rotation.y = cur + delta * Math.min(1, dt * 12);
    }

    // Cámara: detrás del jugador según yaw/pitch, sin atravesar el tronco ni las mesetas.
    const target = new THREE.Vector3(next.x, next.y + 1.7, next.z);
    let dist = c.dist;
    const desired = () =>
      new THREE.Vector3(
        target.x + Math.sin(c.yaw) * Math.cos(c.pitch) * dist,
        target.y + Math.sin(c.pitch) * dist,
        target.z + Math.cos(c.yaw) * Math.cos(c.pitch) * dist,
      );
    let goal = desired();
    const insideSolid = (g: THREE.Vector3) =>
      (OBSTACLES.some((o) => o.r > 1 && Math.hypot(g.x - o.x, g.z - o.z) < o.r + 0.3) && g.y < 8) ||
      RECT_OBSTACLES.some((r) => Math.abs(g.x - r.x) < r.hx + 0.3 && Math.abs(g.z - r.z) < r.hz + 0.3 && g.y < 9);
    for (let i = 0; i < 8 && insideSolid(goal); i++) {
      dist *= 0.8;
      goal = desired();
    }
    const k = still ? 1 : 1 - Math.exp(-dt * 8);
    smoothed.current.lerp(goal, k);
    camera.position.copy(smoothed.current);
    camera.lookAt(target);

    if (onMove && ++frames.current % 15 === 0) onMove(next);
  });

  return (
    <>
      <group ref={group} position={[start.x, 0, start.z]} rotation={[0, start.facing, 0]}>
        <Avatar config={avatar} motion={motion} idleSway={!still} />
      </group>
      <FollowingFox target={player} still={still} />
    </>
  );
}
