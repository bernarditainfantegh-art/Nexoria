import * as THREE from "three";

/**
 * Materiales compartidos (un material por color) para reducir llamadas de dibujo.
 * Acabado mate y suave, coherente entre avatar, mascota y mundo.
 */
const cache = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: string, opts: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; transparent?: boolean; opacity?: number } = {}): THREE.MeshStandardMaterial {
  const key = JSON.stringify([color, opts]);
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.78,
      metalness: opts.metalness ?? 0,
      ...(opts.emissive ? { emissive: new THREE.Color(opts.emissive), emissiveIntensity: opts.emissiveIntensity ?? 1 } : {}),
      ...(opts.transparent ? { transparent: true, opacity: opts.opacity ?? 1, depthWrite: false } : {}),
    });
    cache.set(key, m);
  }
  return m;
}

export const PALETTE = {
  turquesa: "#2ec4b6",
  turquesaOscuro: "#0f5c5c",
  verde: "#6fbf73",
  verdeOscuro: "#3f8f5a",
  coral: "#f08a6c",
  lavanda: "#b79ce8",
  lavandaClara: "#d9c6f5",
  arena: "#f1dfb8",
  piedra: "#e8dcc6",
  piedraOscura: "#c9b89c",
  roca: "#9c8f86",
  oro: "#e2b552",
  madera: "#8a5a3b",
  corteza: "#7b5236",
} as const;
